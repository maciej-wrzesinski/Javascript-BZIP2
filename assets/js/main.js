class Bzip2App {
    constructor() {
        this.bzip2 = new BZIP2();
        this.pageCurrent = 0;
        this.lastPageChange = 0;
        this.isDesktop = false;
        this.isDrawer = false;

        this.loader = document.querySelector('#js-loader');
        this.footer = document.querySelector('footer');
        this.pagesWrapper = document.querySelector('#js-pages-wrapper');
        this.pages = Array.from(document.querySelectorAll('.page-wrapper'));
        this.navigationLinks = Array.from(document.querySelectorAll('.js-href'));
        this.burger = document.querySelector('#burger');
        this.menu = document.querySelector('#menu');
        this.overlay = document.querySelector('.mobile-overlay');
        this.inputText = document.querySelector('#input-text');
        this.outputText = document.querySelector('#output-text');
        this.operationButton = document.querySelector('#bzip2');
        this.status = document.querySelector('#compression-status');
        this.countdown = document.querySelector('#countdown');
        this.joke = document.querySelector('#js-joke');
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.desktopMode = window.matchMedia('(min-width: 992px) and (min-height: 631px)');
        this.drawerMode = window.matchMedia('(max-width: 991.98px)');

        this.bindEvents();
        this.updateLayout();
        this.setActiveLink(0);
        this.updateOperation();
        this.startLoader();
        this.startCountdown();
    }

    bindEvents() {
        this.desktopMode.addEventListener('change', () => this.updateLayout());
        this.drawerMode.addEventListener('change', () => this.updateLayout());
        window.addEventListener('wheel', event => this.handleWheel(event), {passive: true});
        document.addEventListener('keydown', event => this.handleKeyboard(event));

        this.navigationLinks.forEach(link => {
            link.addEventListener('click', event => this.handleNavigation(event));
        });

        this.burger.addEventListener('click', () => this.toggleMobileMenu());
        this.overlay.addEventListener('click', () => this.closeMobileMenu());
        this.inputText.addEventListener('input', () => this.updateOperation());
        this.operationButton.addEventListener('click', () => this.runOperation());
        this.footer.addEventListener('mouseenter', () => this.joke.style.animation = 'fade-in 0.5s ease-out forwards');
    }

    updateLayout() {
        this.isDesktop = this.desktopMode.matches;
        this.isDrawer = this.drawerMode.matches;

        this.pagesWrapper.classList.toggle('is-slider', this.isDesktop);
        this.pagesWrapper.style.transform = this.isDesktop ? this.getTrackTransform() : '';

        if (!this.isDrawer) {
            this.closeMobileMenu(false);
            this.menu.removeAttribute('aria-hidden');
            this.menu.removeAttribute('inert');
        }
        else if (!this.isMenuOpen()) {
            this.menu.setAttribute('aria-hidden', 'true');
            this.menu.setAttribute('inert', '');
        }
    }

    handleNavigation(event) {
        let index = this.pages.findIndex(page => '#' + page.id === event.currentTarget.hash);
        let target = this.pages[index];

        if (this.isDesktop) {
            event.preventDefault();
            this.showPage(index);
        }
        else {
            this.setActiveLink(index);
            window.setTimeout(() => this.closeMobileMenu(false), 0);
            window.setTimeout(() => target.scrollIntoView(), 0);
        }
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
        this.setActiveLink(this.pageCurrent);
    }

    getTrackTransform() {
        return 'translateX(-' + this.pageCurrent * 100 / this.pages.length + '%)';
    }

    setActiveLink(index) {
        let activePage = this.pages[index];

        this.navigationLinks.forEach(link => {
            let active = link.hash === '#' + activePage.id;
            link.removeAttribute('aria-current');
            link.classList.toggle('is-active', active);
            if (active)
                link.setAttribute('aria-current', 'page');
        });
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
        this.menu.classList.add('is-open');
        this.overlay.classList.add('is-open');
        this.menu.removeAttribute('inert');
        this.menu.setAttribute('aria-hidden', 'false');
        this.burger.setAttribute('aria-expanded', 'true');
        this.burger.setAttribute('aria-label', 'Close navigation');
        this.menu.querySelector('a').focus();
    }

    closeMobileMenu(restoreFocus = true) {
        let moveFocus = restoreFocus && this.menu.contains(document.activeElement);

        this.menu.classList.remove('is-open');
        this.overlay.classList.remove('is-open');
        this.burger.setAttribute('aria-expanded', 'false');
        this.burger.setAttribute('aria-label', 'Open navigation');

        if (this.isDrawer) {
            this.menu.setAttribute('aria-hidden', 'true');
            this.menu.setAttribute('inert', '');
        }

        if (moveFocus)
            this.burger.focus();
    }

    updateOperation() {
        let hasInput = this.inputText.value.length > 0;
        let decompress = this.bzip2.isPayload(this.inputText.value);

        this.operationButton.disabled = !hasInput;
        this.operationButton.textContent = decompress ? 'DECOMPRESS' : 'COMPRESS';
        this.operationButton.setAttribute('aria-label', decompress ? 'Decompress input' : 'Compress input');
        this.operationButton.classList.toggle('underline', hasInput);
    }

    runOperation() {
        let text = this.inputText.value;
        let decompress = this.bzip2.isPayload(text);

        this.operationButton.disabled = true;
        this.operationButton.setAttribute('aria-busy', 'true');
        this.operationButton.textContent = decompress ? 'DECOMPRESSING...' : 'COMPRESSING...';

        window.setTimeout(() => {
            try {
                this.outputText.value = decompress ? this.bzip2.decompress(text) : this.bzip2.compress(text);
                this.status.textContent = decompress ? 'Decompression complete.' : 'Compression complete.';
            }
            catch (error) {
                this.outputText.value = error instanceof Error ? error.message : 'Operation failed.';
                this.status.textContent = 'Operation failed: ' + this.outputText.value;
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
            window.setTimeout(() => {
                this.loader.classList.add('is-hidden');
            }, 2000);
        }
    }

    startCountdown() {
        window.setInterval(() => {
            let value = parseInt(this.countdown.textContent, 2) - 1;
            this.countdown.textContent = (
                value < 0 ? '1111111111111111111' : value.toString(2).padStart(19, '0')
            );
        }, 100);
    }
}

new Bzip2App();
