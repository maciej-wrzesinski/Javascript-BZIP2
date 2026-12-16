/* Page related things */

class Bzip2App {
    constructor() {
        this.bzip2 = new BZIP2();
        this.controller = new AbortController();
        this.pageCurrent = 0;
        this.lastPageChange = 0;
        this.loaderTimer = 0;
        this.operationTimer = 0;
        this.countdownFrame = 0;
        this.isDesktop = false;

        this.loader = document.querySelector('#js-loader');
        this.header = document.querySelector('header');
        this.footer = document.querySelector('footer');
        this.pagesWrapper = document.querySelector('#js-pages-wrapper');
        this.pages = Array.from(document.querySelectorAll('.page-wrapper'));
        this.desktopLinks = Array.from(document.querySelectorAll('.js-href'));
        this.mobileLinks = Array.from(document.querySelectorAll('.js-mobile-href'));
        this.burger = document.querySelector('#burger');
        this.mobileMenu = document.querySelector('#mobile-menu');
        this.overlay = document.querySelector('.mobile-overlay');
        this.input = document.querySelector('#inputarea');
        this.output = document.querySelector('#outputarea');
        this.operationButton = document.querySelector('#bzip2');
        this.status = document.querySelector('#compression-status');
        this.countdown = document.querySelector('#countdown');
        this.joke = document.querySelector('#js-joke');
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

        this.bindEvents();
        this.updateLayout();
        this.setActiveDesktopLink(this.desktopLinks[0]);
        this.updateOperation();
        this.startLoader();
        this.startCountdown();
    }

    bindEvents() {
        let options = {signal: this.controller.signal};

        window.addEventListener('resize', () => this.updateLayout(), options);
        window.addEventListener('wheel', event => this.handleWheel(event), {passive: true, signal: this.controller.signal});
        window.addEventListener('pagehide', () => this.destroy(), {once: true, signal: this.controller.signal});
        document.addEventListener('keydown', event => this.handleKeyboard(event), options);

        this.desktopLinks.forEach((link, index) => {
            link.addEventListener('click', event => this.handlePageClick(event, index), options);
        });
        this.mobileLinks.forEach(link => {
            link.addEventListener('click', event => this.handleMobileLink(event), options);
        });

        this.burger.addEventListener('click', () => this.toggleMobileMenu(), options);
        this.overlay.addEventListener('click', () => this.closeMobileMenu(), options);
        this.input.addEventListener('input', () => this.updateOperation(), options);
        this.operationButton.addEventListener('click', () => this.runOperation(), options);
        this.footer.addEventListener('mouseenter', () => this.joke.style.animation = 'fade-in 0.5s ease-out forwards', options);
    }

    updateLayout() {
        this.isDesktop = window.innerWidth > 991 && window.innerHeight > 630;
        let height = window.innerHeight - this.header.offsetHeight - this.footer.offsetHeight;
        let pageHeight = Math.max(height, 500);

        this.pagesWrapper.classList.toggle('is-slider', this.isDesktop);
        this.pagesWrapper.style.width = this.isDesktop ? this.pages.length * 100 + '%' : '';
        this.pagesWrapper.style.display = this.isDesktop ? 'flex' : '';
        this.pagesWrapper.style.transform = this.isDesktop ? this.getTrackTransform() : '';

        this.pages.forEach(page => {
            page.style.width = this.isDesktop ? 100 / this.pages.length + '%' : '';
            page.style.height = pageHeight + 'px';
        });

        if (this.isDesktop)
            this.closeMobileMenu(false);
    }

    handlePageClick(event, index) {
        if (!this.isDesktop)
            return;

        event.preventDefault();
        this.showPage(index);
    }

    handleMobileLink(event) {
        this.setActiveMobileLink(event.currentTarget);
        this.closeMobileMenu(false);
    }

    handleWheel(event) {
        if (!this.isDesktop || this.isEditable(event.target) || Math.abs(event.deltaY) < 1)
            return;

        let now = Date.now();
        if (now - this.lastPageChange < 250)
            return;

        this.lastPageChange = now;
        this.showPage(this.pageCurrent + (event.deltaY > 0 ? 1 : -1));
    }

    handleKeyboard(event) {
        if (event.key === 'Escape' && this.isMenuOpen()) {
            this.closeMobileMenu();
            return;
        }

        if (!this.isDesktop || this.isEditable(event.target))
            return;

        if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            event.preventDefault();
            this.showPage(this.pageCurrent - 1);
        }
        else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            event.preventDefault();
            this.showPage(this.pageCurrent + 1);
        }
    }

    isEditable(target) {
        return target instanceof Element &&
            target.closest('input, textarea, select, [contenteditable="true"]') !== null;
    }

    showPage(index) {
        this.pageCurrent = Math.max(0, Math.min(index, this.pages.length - 1));
        this.pagesWrapper.style.transform = this.getTrackTransform();
        this.setActiveDesktopLink(this.desktopLinks[this.pageCurrent]);
    }

    getTrackTransform() {
        return 'translateX(-' + this.pageCurrent * 100 / this.pages.length + '%)';
    }

    setActiveDesktopLink(activeLink) {
        this.desktopLinks.forEach(link => {
            link.removeAttribute('aria-current');
            link.querySelector('.hr').classList.remove('underline');
            link.querySelector('.hr').style.display = 'none';
        });

        activeLink.setAttribute('aria-current', 'page');
        activeLink.querySelector('.hr').classList.add('underline');
        activeLink.querySelector('.hr').style.display = '';
    }

    setActiveMobileLink(activeLink) {
        this.mobileLinks.forEach(link => link.removeAttribute('aria-current'));
        activeLink.setAttribute('aria-current', 'page');
    }

    toggleMobileMenu() {
        if (this.isMenuOpen())
            this.closeMobileMenu();
        else
            this.openMobileMenu();
    }

    isMenuOpen() {
        return this.burger.getAttribute('aria-expanded') === 'true';
    }

    openMobileMenu() {
        this.mobileMenu.classList.add('is-open');
        this.overlay.classList.add('is-open');
        this.mobileMenu.removeAttribute('inert');
        this.mobileMenu.setAttribute('aria-hidden', 'false');
        this.burger.setAttribute('aria-expanded', 'true');
        this.burger.setAttribute('aria-label', 'Close navigation');
        this.mobileLinks[0].focus();
    }

    closeMobileMenu(restoreFocus = true) {
        let moveFocus = restoreFocus && this.mobileMenu.contains(document.activeElement);

        this.mobileMenu.classList.remove('is-open');
        this.overlay.classList.remove('is-open');
        this.mobileMenu.setAttribute('aria-hidden', 'true');
        this.mobileMenu.setAttribute('inert', '');
        this.burger.setAttribute('aria-expanded', 'false');
        this.burger.setAttribute('aria-label', 'Open navigation');

        if (moveFocus)
            this.burger.focus();
    }

    updateOperation() {
        let hasInput = this.input.value.length > 0;
        let decompress = this.bzip2.isPayload(this.input.value);

        this.operationButton.disabled = !hasInput;
        this.operationButton.textContent = decompress ? 'DECOMPRESS' : 'COMPRESS';
        this.operationButton.setAttribute('aria-label', decompress ? 'Decompress input' : 'Compress input');
        this.operationButton.classList.toggle('underline', hasInput);
    }

    runOperation() {
        let text = this.input.value;
        let decompress = this.bzip2.isPayload(text);

        this.operationButton.disabled = true;
        this.operationButton.setAttribute('aria-busy', 'true');
        this.operationButton.textContent = decompress ? 'DECOMPRESSING...' : 'COMPRESSING...';

        this.operationTimer = window.setTimeout(() => {
            try {
                this.output.value = decompress ? this.bzip2.decompress(text) : this.bzip2.compress(text);
                this.status.textContent = decompress ? 'Decompression complete.' : 'Compression complete.';
            }
            catch (error) {
                this.output.value = error instanceof Error ? error.message : 'Operation failed.';
                this.status.textContent = 'Operation failed: ' + this.output.value;
            }
            finally {
                this.operationButton.removeAttribute('aria-busy');
                this.updateOperation();
            }
        }, 0);
    }

    startLoader() {
        document.body.classList.toggle('reduced-motion', this.reducedMotion.matches);
        this.loader.hidden = this.reducedMotion.matches;

        if (!this.reducedMotion.matches) {
            this.loaderTimer = window.setTimeout(() => {
                this.loader.classList.add('is-hidden');
            }, 2000);
        }
    }

    startCountdown() {
        let update = () => {
            let value = parseInt(this.countdown.textContent, 2) - 1;
            this.countdown.textContent = (
                value < 0 ? '1111111111111111111' : value.toString(2).padStart(19, '0')
            );
            this.countdownFrame = window.requestAnimationFrame(update);
        };

        this.countdownFrame = window.requestAnimationFrame(update);
    }

    destroy() {
        this.controller.abort();
        window.clearTimeout(this.loaderTimer);
        window.clearTimeout(this.operationTimer);
        window.cancelAnimationFrame(this.countdownFrame);
    }
}

new Bzip2App();
