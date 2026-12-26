class BZIP2 {
    static marker = [74, 66, 90, 50];
    static version = 2;
    static blockSize = 8192;
    static maximumInputBytes = 1024 * 1024;

    compress(text) {
        if (typeof text !== 'string')
            throw new TypeError('Input must be a string.');

        let bytes = new TextEncoder().encode(text);
        if (bytes.length > BZIP2.maximumInputBytes)
            throw new Error('Input exceeds the 1 MiB limit.');

        let transformed = this.transformBwtBlocks(bytes);
        let moved = this.transformMtfBlocks(transformed.output, transformed.blocks);
        let huffman = this.encodeHuffman(moved);
        let payload = this.encodePayload(bytes.length, transformed.blocks, huffman);

        return this.toBase64(payload);
    }

    decompress(payload) {
        if (typeof payload !== 'string')
            throw new TypeError('Payload must be a string.');

        let data = this.decodePayload(this.fromBase64(payload));
        let moved = this.decodeHuffman(data.huffman);
        let transformed = this.inverseMtfBlocks(moved, data.blocks);
        let bytes = this.inverseBwtBlocks(transformed, data.blocks);

        if (bytes.length !== data.originalLength)
            throw new Error('Invalid compressed payload length.');

        return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    }

    isPayload(payload) {
        if (typeof payload !== 'string' || payload.length === 0)
            return false;

        let bytes;
        try {
            bytes = this.fromBase64(payload);
        }
        catch (error) {
            return false;
        }

        if (bytes.length < BZIP2.marker.length)
            return false;

        for (let i = 0; i < BZIP2.marker.length; i++) {
            if (bytes[i] !== BZIP2.marker[i])
                return false;
        }

        return true;
    }

    transformBwtBlocks(bytes) {
        let blocks = [];
        let output = new Uint8Array(bytes.length);
        let outputOffset = 0;

        for (let offset = 0; offset < bytes.length; offset += BZIP2.blockSize) {
            let input = bytes.slice(offset, Math.min(offset + BZIP2.blockSize, bytes.length));
            let transformed = this.transformBwt(input);
            output.set(transformed.bytes, outputOffset);
            blocks.push({
                length: input.length,
                primaryIndex: transformed.primaryIndex
            });
            outputOffset += input.length;
        }

        return {
            output: output,
            blocks: blocks
        };
    }

    transformBwt(bytes) {
        if (bytes.length === 0)
            return {bytes: bytes.slice(), primaryIndex: 0};

        let size = bytes.length;
        let indices = Array.from({length: size}, function (value, index) {
            return index;
        });
        let ranks = Array.from(bytes);

        for (let width = 1; width < size; width *= 2) {
            indices.sort(function (left, right) {
                let difference = ranks[left] - ranks[right];
                if (difference !== 0)
                    return difference;

                difference = ranks[(left + width) % size] - ranks[(right + width) % size];
                return difference || left - right;
            });

            let nextRanks = new Array(size);
            nextRanks[indices[0]] = 0;
            for (let i = 1; i < size; i++) {
                let previous = indices[i - 1];
                let current = indices[i];
                let same = ranks[previous] === ranks[current] &&
                    ranks[(previous + width) % size] === ranks[(current + width) % size];
                nextRanks[current] = nextRanks[previous] + (same ? 0 : 1);
            }
            ranks = nextRanks;
        }

        indices.sort(function (left, right) {
            return ranks[left] - ranks[right] || left - right;
        });

        let output = new Uint8Array(bytes.length);
        let primaryIndex = 0;
        for (let i = 0; i < indices.length; i++) {
            output[i] = bytes[(indices[i] + size - 1) % size];
            if (indices[i] === 0)
                primaryIndex = i;
        }

        return {
            bytes: output,
            primaryIndex: primaryIndex
        };
    }

    inverseBwtBlocks(bytes, blocks) {
        let output = new Uint8Array(bytes.length);
        let offset = 0;

        for (let block of blocks) {
            if (block.length === 0 || offset + block.length > bytes.length)
                throw new Error('Invalid BWT block length.');

            let transformed = bytes.slice(offset, offset + block.length);
            output.set(this.inverseBwt(transformed, block.primaryIndex), offset);
            offset += block.length;
        }

        if (offset !== bytes.length)
            throw new Error('Invalid BWT block boundaries.');

        return output;
    }

    inverseBwt(bytes, primaryIndex) {
        if (bytes.length === 0)
            return bytes;
        if (!Number.isInteger(primaryIndex) || primaryIndex < 0 || primaryIndex >= bytes.length)
            throw new Error('Invalid BWT primary index.');

        let counts = new Uint32Array(256);
        for (let byte of bytes)
            counts[byte]++;

        let starts = new Uint32Array(256);
        let total = 0;
        for (let i = 0; i < counts.length; i++) {
            starts[i] = total;
            total += counts[i];
        }

        let seen = new Uint32Array(256);
        let mapping = new Uint32Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) {
            mapping[starts[bytes[i]] + seen[bytes[i]]] = i;
            seen[bytes[i]]++;
        }

        let output = new Uint8Array(bytes.length);
        let row = primaryIndex;
        for (let i = 0; i < bytes.length; i++) {
            row = mapping[row];
            output[i] = bytes[row];
        }

        return output;
    }

    transformMtfBlocks(bytes, blocks) {
        let output = new Uint8Array(bytes.length);
        let offset = 0;

        for (let block of blocks) {
            if (block.length === 0 || offset + block.length > bytes.length)
                throw new Error('Invalid MTF block length.');

            output.set(this.transformMtf(bytes.slice(offset, offset + block.length)), offset);
            offset += block.length;
        }

        if (offset !== bytes.length)
            throw new Error('Invalid MTF block boundaries.');

        return output;
    }

    transformMtf(bytes) {
        let alphabet = new Uint16Array(256);
        let output = new Uint8Array(bytes.length);

        for (let i = 0; i < alphabet.length; i++)
            alphabet[i] = i;

        for (let i = 0; i < bytes.length; i++) {
            let index = 0;
            while (alphabet[index] !== bytes[i])
                index++;

            output[i] = index;
            while (index > 0) {
                alphabet[index] = alphabet[index - 1];
                index--;
            }
            alphabet[0] = bytes[i];
        }

        return output;
    }

    inverseMtfBlocks(bytes, blocks) {
        let output = new Uint8Array(bytes.length);
        let offset = 0;

        for (let block of blocks) {
            if (block.length === 0 || offset + block.length > bytes.length)
                throw new Error('Invalid MTF block length.');

            output.set(this.inverseMtf(bytes.slice(offset, offset + block.length)), offset);
            offset += block.length;
        }

        if (offset !== bytes.length)
            throw new Error('Invalid MTF block boundaries.');

        return output;
    }

    inverseMtf(bytes) {
        let alphabet = new Uint16Array(256);
        let output = new Uint8Array(bytes.length);

        for (let i = 0; i < alphabet.length; i++)
            alphabet[i] = i;

        for (let i = 0; i < bytes.length; i++) {
            let value = alphabet[bytes[i]];
            output[i] = value;
            let index = bytes[i];
            while (index > 0) {
                alphabet[index] = alphabet[index - 1];
                index--;
            }
            alphabet[0] = value;
        }

        return output;
    }

    encodeHuffman(bytes) {
        let frequencies = new Uint32Array(256);
        for (let byte of bytes)
            frequencies[byte]++;

        let nodes = [];
        for (let i = 0; i < frequencies.length; i++) {
            if (frequencies[i] > 0)
                nodes.push({symbol: i, frequency: frequencies[i], order: i});
        }

        let lengths = new Uint8Array(256);
        if (nodes.length === 0)
            return {lengths: lengths, bitLength: 0, bits: new Uint8Array(0)};
        if (nodes.length === 1) {
            lengths[nodes[0].symbol] = 1;
            return {
                lengths: lengths,
                bitLength: bytes.length,
                bits: new Uint8Array(Math.ceil(bytes.length / 8))
            };
        }

        let order = 256;
        while (nodes.length > 1) {
            nodes.sort(function (left, right) {
                return left.frequency - right.frequency || left.order - right.order;
            });
            let left = nodes.shift();
            let right = nodes.shift();
            nodes.push({
                frequency: left.frequency + right.frequency,
                order: order++,
                left: left,
                right: right
            });
        }

        this.findCodeLengths(nodes[0], 0, lengths);
        let codes = this.createCanonicalCodes(lengths);
        return this.encodeHuffmanBits(bytes, codes, lengths);
    }

    decodeHuffman(huffman) {
        this.validateHuffman(huffman);

        if (huffman.bitLength === 0)
            return new Uint8Array(huffman.symbolCount);

        let codes = this.createCanonicalCodes(huffman.lengths);
        let decoder = [];
        for (let symbol = 0; symbol < codes.length; symbol++) {
            if (codes[symbol].length > 0)
                decoder.push({symbol: symbol, value: codes[symbol].value, length: codes[symbol].length});
        }

        return this.decodeHuffmanBits(huffman, decoder);
    }

    findCodeLengths(node, depth, lengths) {
        if (node.symbol !== undefined) {
            lengths[node.symbol] = Math.max(depth, 1);
            return;
        }

        this.findCodeLengths(node.left, depth + 1, lengths);
        this.findCodeLengths(node.right, depth + 1, lengths);
    }

    createCanonicalCodes(lengths) {
        if (!(lengths instanceof Uint8Array) || lengths.length !== 256)
            throw new Error('Invalid Huffman table.');

        let entries = [];
        for (let symbol = 0; symbol < lengths.length; symbol++) {
            if (lengths[symbol] > 0)
                entries.push({symbol: symbol, length: lengths[symbol]});
        }

        entries.sort(function (left, right) {
            return left.length - right.length || left.symbol - right.symbol;
        });

        let codes = Array.from({length: 256}, function () {
            return {value: 0n, length: 0};
        });
        // A 256-symbol tree can require code values wider than 32 bits.
        let value = 0n;
        let previousLength = 0;

        for (let entry of entries) {
            value <<= BigInt(entry.length - previousLength);
            if (value >= 1n << BigInt(entry.length))
                throw new Error('Invalid Huffman code table.');

            codes[entry.symbol] = {value: value, length: entry.length};
            value++;
            previousLength = entry.length;
        }

        return codes;
    }

    validateHuffman(huffman) {
        if (!Number.isInteger(huffman.symbolCount) || huffman.symbolCount < 0)
            throw new Error('Invalid Huffman symbol count.');
        if (!Number.isInteger(huffman.bitLength) || huffman.bitLength < 0)
            throw new Error('Invalid Huffman bit length.');
        if (!(huffman.lengths instanceof Uint8Array) || huffman.lengths.length !== 256)
            throw new Error('Invalid Huffman table.');
        if (!(huffman.bits instanceof Uint8Array))
            throw new Error('Invalid Huffman data.');
        if (Math.ceil(huffman.bitLength / 8) !== huffman.bits.length)
            throw new Error('Invalid Huffman data length.');

        let entries = 0;
        let maximumLength = 0;
        let singleLength = 0;
        for (let length of huffman.lengths) {
            if (length > 0) {
                entries++;
                maximumLength = Math.max(maximumLength, length);
                singleLength = length;
            }
        }

        if (huffman.symbolCount === 0) {
            if (entries !== 0 || huffman.bitLength !== 0)
                throw new Error('Invalid empty Huffman data.');
            return;
        }

        if (entries === 0)
            throw new Error('Invalid Huffman code table.');
        if (entries > 1) {
            let available = 1n << BigInt(maximumLength);
            let used = 0n;
            for (let length of huffman.lengths) {
                if (length > 0)
                    used += 1n << BigInt(maximumLength - length);
                if (used > available)
                    throw new Error('Invalid Huffman code table.');
            }
            if (used !== available)
                throw new Error('Incomplete Huffman code table.');
        }
        if (entries === 1 && singleLength !== 1)
            throw new Error('Invalid single-symbol Huffman table.');
        if (huffman.bitLength === 0)
            throw new Error('Invalid Huffman data length.');

        let usedBits = huffman.bitLength % 8;
        if (usedBits > 0) {
            let paddingMask = 2 ** (8 - usedBits) - 1;
            if ((huffman.bits[huffman.bits.length - 1] & paddingMask) !== 0)
                throw new Error('Invalid Huffman padding.');
        }
    }

    encodeHuffmanBits(bytes, codes, lengths) {
        let output = [];
        let bitLength = 0;
        let byte = 0;
        let offset = 0;

        for (let symbol of bytes) {
            let code = codes[symbol];
            if (code.length === 0)
                throw new Error('Missing Huffman code.');

            for (let bit = code.length - 1; bit >= 0; bit--) {
                byte = byte * 2 + Number(code.value >> BigInt(bit) & 1n);
                offset++;
                bitLength++;
                if (offset === 8) {
                    output.push(byte);
                    byte = 0;
                    offset = 0;
                }
            }
        }

        if (offset > 0)
            output.push(byte << (8 - offset));

        return {
            lengths: lengths,
            bitLength: bitLength,
            bits: new Uint8Array(output)
        };
    }

    decodeHuffmanBits(huffman, decoder) {
        if (decoder.length === 0)
            throw new Error('Invalid Huffman code table.');

        let output = new Uint8Array(huffman.symbolCount);
        let position = 0;
        let value = 0n;
        let length = 0;
        let count = 0;
        let maximumLength = Math.max(...huffman.lengths);

        while (position < huffman.bitLength && count < output.length) {
            let byte = huffman.bits[Math.floor(position / 8)];
            let bit = 7 - position % 8;
            value = value * 2n + BigInt(byte >>> bit & 1);
            position++;
            length++;

            let symbol = -1;
            for (let entry of decoder) {
                if (entry.length === length && entry.value === value) {
                    symbol = entry.symbol;
                    break;
                }
            }

            if (symbol >= 0) {
                output[count++] = symbol;
                value = 0n;
                length = 0;
            }
            else if (length > maximumLength) {
                throw new Error('Invalid Huffman data.');
            }
        }

        if (count !== output.length || position < huffman.bitLength || value !== 0n || length !== 0)
            throw new Error('Invalid Huffman data.');

        return output;
    }

    encodePayload(originalLength, blocks, huffman) {
        /*
        Payload: "JBZ2", version, original UTF-8 length, BWT block count,
        [block length, primary index] pairs, Huffman table count, bit length,
        [symbol, code length] pairs, data bits.
        */
        let symbolLengths = [];
        for (let symbol = 0; symbol < huffman.lengths.length; symbol++) {
            if (huffman.lengths[symbol] > 0)
                symbolLengths.push([symbol, huffman.lengths[symbol]]);
        }

        if (blocks.length > 65535)
            throw new Error('Too many BWT blocks.');

        let bytes = new Uint8Array(17 + blocks.length * 4 + symbolLengths.length * 2 + huffman.bits.length);
        let offset = 0;

        for (let value of BZIP2.marker)
            bytes[offset++] = value;
        bytes[offset++] = BZIP2.version;
        this.writeUint32(bytes, offset, originalLength);
        offset += 4;
        this.writeUint16(bytes, offset, blocks.length);
        offset += 2;

        for (let block of blocks) {
            this.writeUint16(bytes, offset, block.length);
            offset += 2;
            this.writeUint16(bytes, offset, block.primaryIndex);
            offset += 2;
        }

        this.writeUint16(bytes, offset, symbolLengths.length);
        offset += 2;
        this.writeUint32(bytes, offset, huffman.bitLength);
        offset += 4;

        for (let entry of symbolLengths) {
            bytes[offset++] = entry[0];
            bytes[offset++] = entry[1];
        }
        bytes.set(huffman.bits, offset);

        return bytes;
    }

    decodePayload(bytes) {
        if (bytes.length < 17)
            throw new Error('Invalid compressed payload.');

        for (let i = 0; i < BZIP2.marker.length; i++) {
            if (bytes[i] !== BZIP2.marker[i])
                throw new Error('Invalid compressed payload marker.');
        }
        if (bytes[4] !== BZIP2.version)
            throw new Error('Unsupported compressed payload version.');

        let originalLength = this.readUint32(bytes, 5);
        let blockCount = this.readUint16(bytes, 9);
        let blockEnd = 11 + blockCount * 4;

        if (originalLength > BZIP2.maximumInputBytes)
            throw new Error('Compressed input exceeds the 1 MiB limit.');
        if (blockEnd + 6 > bytes.length)
            throw new Error('Invalid BWT block metadata.');

        let blocks = [];
        let transformedLength = 0;
        let offset = 11;
        for (let i = 0; i < blockCount; i++) {
            let length = this.readUint16(bytes, offset);
            let primaryIndex = this.readUint16(bytes, offset + 2);
            offset += 4;

            if (length === 0 || length > BZIP2.blockSize || primaryIndex >= length)
                throw new Error('Invalid BWT block metadata.');

            blocks.push({length: length, primaryIndex: primaryIndex});
            transformedLength += length;
        }

        if (transformedLength !== originalLength)
            throw new Error('Invalid BWT block boundaries.');

        let tableCount = this.readUint16(bytes, offset);
        let bitLength = this.readUint32(bytes, offset + 2);
        offset += 6;
        let tableEnd = offset + tableCount * 2;

        if (tableCount > 256 || tableEnd > bytes.length)
            throw new Error('Invalid Huffman metadata.');

        let byteLength = Math.ceil(bitLength / 8);
        if (tableEnd + byteLength !== bytes.length)
            throw new Error('Invalid compressed payload length.');

        let lengths = new Uint8Array(256);
        for (let i = 0; i < tableCount; i++) {
            let symbol = bytes[offset++];
            let length = bytes[offset++];
            if (lengths[symbol] !== 0 || length === 0)
                throw new Error('Invalid Huffman metadata.');
            lengths[symbol] = length;
        }

        return {
            originalLength: originalLength,
            blocks: blocks,
            huffman: {
                symbolCount: originalLength,
                lengths: lengths,
                bitLength: bitLength,
                bits: bytes.slice(offset)
            }
        };
    }

    toBase64(bytes) {
        let string = '';
        for (let byte of bytes)
            string += String.fromCharCode(byte);
        return btoa(string);
    }

    fromBase64(payload) {
        let string;
        try {
            string = atob(payload);
        }
        catch (error) {
            throw new Error('Invalid Base64 payload.');
        }

        if (btoa(string) !== payload)
            throw new Error('Invalid Base64 payload.');

        let bytes = new Uint8Array(string.length);
        for (let i = 0; i < string.length; i++)
            bytes[i] = string.charCodeAt(i);
        return bytes;
    }

    writeUint16(bytes, offset, value) {
        bytes[offset] = value;
        bytes[offset + 1] = value >>> 8;
    }

    readUint16(bytes, offset) {
        return bytes[offset] | bytes[offset + 1] << 8;
    }

    writeUint32(bytes, offset, value) {
        bytes[offset] = value;
        bytes[offset + 1] = value >>> 8;
        bytes[offset + 2] = value >>> 16;
        bytes[offset + 3] = value >>> 24;
    }

    readUint32(bytes, offset) {
        return (
            bytes[offset] +
            bytes[offset + 1] * 256 +
            bytes[offset + 2] * 65536 +
            bytes[offset + 3] * 16777216
        ) >>> 0;
    }
}
