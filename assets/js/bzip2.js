/* BZIP2 algorithm */

class BZIP2 {
    static marker = [74, 66, 90, 50];
    static version = 1;

    compress(text) {
        if (typeof text !== 'string')
            throw new TypeError('Input must be a string.');

        let bytes = new TextEncoder().encode(text);
        let transformed = this.doBurrowsWheelerTransform(bytes);
        let moved = this.doMoveToFront(transformed.bytes);
        let huffman = this.doHuffman(moved);
        let payload = this.createPayload(bytes.length, transformed.primaryIndex, huffman);

        return this.toBase64(payload);
    }

    decompress(payload) {
        if (typeof payload !== 'string')
            throw new TypeError('Payload must be a string.');

        let data = this.readPayload(this.fromBase64(payload));
        let moved = this.undoHuffman(data.huffman);
        let transformed = this.undoMoveToFront(moved);
        let bytes = this.undoBurrowsWheelerTransform(transformed, data.primaryIndex);

        if (bytes.length !== data.originalLength)
            throw new Error('Invalid compressed payload length.');

        return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    }

    doBurrowsWheelerTransform(bytes) {
        let indices = Array.from({length: bytes.length}, function (value, index) {
            return index;
        });

        indices.sort(function (left, right) {
            for (let offset = 0; offset < bytes.length; offset++) {
                let difference = bytes[(left + offset) % bytes.length] - bytes[(right + offset) % bytes.length];
                if (difference !== 0)
                    return difference;
            }
            return left - right;
        });

        let output = new Uint8Array(bytes.length);
        let primaryIndex = 0;
        for (let i = 0; i < indices.length; i++) {
            output[i] = bytes[(indices[i] + bytes.length - 1) % bytes.length];
            if (indices[i] === 0)
                primaryIndex = i;
        }

        return {
            bytes: output,
            primaryIndex: primaryIndex
        };
    }

    undoBurrowsWheelerTransform(bytes, primaryIndex) {
        if (bytes.length === 0)
            return bytes;
        if (primaryIndex < 0 || primaryIndex >= bytes.length)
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

    doMoveToFront(bytes) {
        let alphabet = Array.from({length: 256}, function (value, index) {
            return index;
        });
        let output = new Uint8Array(bytes.length);

        for (let i = 0; i < bytes.length; i++) {
            let index = alphabet.indexOf(bytes[i]);
            output[i] = index;
            alphabet.splice(index, 1);
            alphabet.unshift(bytes[i]);
        }

        return output;
    }

    undoMoveToFront(bytes) {
        let alphabet = Array.from({length: 256}, function (value, index) {
            return index;
        });
        let output = new Uint8Array(bytes.length);

        for (let i = 0; i < bytes.length; i++) {
            let value = alphabet[bytes[i]];
            output[i] = value;
            alphabet.splice(bytes[i], 1);
            alphabet.unshift(value);
        }

        return output;
    }

    doHuffman(bytes) {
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

        this.setCodeLengths(nodes[0], 0, lengths);
        let codes = this.createCanonicalCodes(lengths);
        let writer = new BitWriter();

        for (let byte of bytes) {
            let code = codes[byte];
            writer.write(code.value, code.length);
        }

        return {
            lengths: lengths,
            bitLength: writer.length,
            bits: writer.toBytes()
        };
    }

    undoHuffman(huffman) {
        if (huffman.bitLength === 0)
            return new Uint8Array(huffman.symbolCount);

        let codes = this.createCanonicalCodes(huffman.lengths);
        let decoder = [];
        for (let symbol = 0; symbol < codes.length; symbol++) {
            if (codes[symbol].length > 0)
                decoder.push({symbol: symbol, value: codes[symbol].value, length: codes[symbol].length});
        }

        let output = new Uint8Array(huffman.symbolCount);
        let reader = new BitReader(huffman.bits, huffman.bitLength);
        let value = 0;
        let length = 0;
        let count = 0;

        while (reader.hasBits() && count < output.length) {
            value = value * 2 + reader.read();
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
                value = 0;
                length = 0;
            }
        }

        if (count !== output.length || reader.hasBits() || value !== 0 || length !== 0)
            throw new Error('Invalid Huffman data.');

        return output;
    }

    setCodeLengths(node, depth, lengths) {
        if (node.symbol !== undefined) {
            lengths[node.symbol] = Math.max(depth, 1);
            return;
        }

        this.setCodeLengths(node.left, depth + 1, lengths);
        this.setCodeLengths(node.right, depth + 1, lengths);
    }

    createCanonicalCodes(lengths) {
        let entries = [];
        for (let symbol = 0; symbol < lengths.length; symbol++) {
            if (lengths[symbol] > 0)
                entries.push({symbol: symbol, length: lengths[symbol]});
        }

        entries.sort(function (left, right) {
            return left.length - right.length || left.symbol - right.symbol;
        });

        let codes = Array.from({length: 256}, function () {
            return {value: 0, length: 0};
        });
        let value = 0;
        let previousLength = 0;

        for (let entry of entries) {
            value <<= entry.length - previousLength;
            codes[entry.symbol] = {value: value, length: entry.length};
            value++;
            previousLength = entry.length;
        }

        return codes;
    }

    createPayload(originalLength, primaryIndex, huffman) {
        /*
        Payload: "JBZ2", version, original UTF-8 length, BWT primary index,
        Huffman table count, bit length, [symbol, code length] pairs, data bits.
        */
        let symbolLengths = [];
        for (let symbol = 0; symbol < huffman.lengths.length; symbol++) {
            if (huffman.lengths[symbol] > 0)
                symbolLengths.push([symbol, huffman.lengths[symbol]]);
        }

        let bytes = new Uint8Array(19 + symbolLengths.length * 2 + huffman.bits.length);
        let offset = 0;

        for (let value of BZIP2.marker)
            bytes[offset++] = value;
        bytes[offset++] = BZIP2.version;
        this.writeUint32(bytes, offset, originalLength);
        offset += 4;
        this.writeUint32(bytes, offset, primaryIndex);
        offset += 4;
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

    readPayload(bytes) {
        if (bytes.length < 18)
            throw new Error('Invalid compressed payload.');

        for (let i = 0; i < BZIP2.marker.length; i++) {
            if (bytes[i] !== BZIP2.marker[i])
                throw new Error('Invalid compressed payload marker.');
        }
        if (bytes[4] !== BZIP2.version)
            throw new Error('Unsupported compressed payload version.');

        let originalLength = this.readUint32(bytes, 5);
        let primaryIndex = this.readUint32(bytes, 9);
        let tableCount = this.readUint16(bytes, 13);
        let bitLength = this.readUint32(bytes, 15);
        let tableEnd = 19 + tableCount * 2;

        if (tableCount > 256 || tableEnd > bytes.length)
            throw new Error('Invalid Huffman metadata.');

        let byteLength = Math.ceil(bitLength / 8);
        if (tableEnd + byteLength !== bytes.length)
            throw new Error('Invalid compressed payload length.');

        let lengths = new Uint8Array(256);
        let offset = 19;
        for (let i = 0; i < tableCount; i++) {
            let symbol = bytes[offset++];
            let length = bytes[offset++];
            if (lengths[symbol] !== 0 || length === 0)
                throw new Error('Invalid Huffman metadata.');
            lengths[symbol] = length;
        }

        return {
            originalLength: originalLength,
            primaryIndex: primaryIndex,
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

class BitWriter {
    constructor() {
        this.bytes = [];
        this.length = 0;
        this.byte = 0;
        this.offset = 0;
    }

    write(value, length) {
        for (let bit = length - 1; bit >= 0; bit--) {
            this.byte = this.byte * 2 + ((value >>> bit) & 1);
            this.offset++;
            this.length++;
            if (this.offset === 8) {
                this.bytes.push(this.byte);
                this.byte = 0;
                this.offset = 0;
            }
        }
    }

    toBytes() {
        if (this.offset > 0)
            this.bytes.push(this.byte << (8 - this.offset));
        return new Uint8Array(this.bytes);
    }
}

class BitReader {
    constructor(bytes, length) {
        this.bytes = bytes;
        this.length = length;
        this.position = 0;
    }

    hasBits() {
        return this.position < this.length;
    }

    read() {
        let byte = this.bytes[Math.floor(this.position / 8)];
        let bit = 7 - this.position % 8;
        this.position++;
        return byte >>> bit & 1;
    }
}
