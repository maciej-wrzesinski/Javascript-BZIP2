
/* Page related things */

var pageArray = [];
var pagePosition = [];
var pageCurrent = 0;
var pageWidth = 0;

var canScrollMore = 1;

var isMobile = 0;

$(window)
    .on('load', function() {
        setTimeout(
            function() {
                $('#js-loader').fadeOut();
            }, 2000);
    })
    .on('resize', function(){
        setMobile();
        buttonsInit();
    });

$(function() {
    //Pagination on mobile
    setMobile();

    //Initialize pages
    buttonsInit();

    //Little counter on footer
    countdownInit();

    //Work out the scrolling and arrows
    triggerPageRotation();

    //turn off all animations after x seconds so the resize works fine

    //BZIP2 work work work
    let bzip2 = new BZIP2();
    triggerCompression(bzip2);


    //test


    const closeMobileMenu = function () {
        let moveFocus = $('#mobile-menu').has(document.activeElement).length > 0;
        $('.mobile-overlay').animate({opacity:0}, 100, function () { $(this).css('display', ''); });
        $('#mobile-menu')
            .animate({'left':'-250px'}, 100)
            .attr('aria-hidden', 'true')
            .attr('inert', '');
        $('#burger')
            .attr('aria-expanded', 'false')
            .attr('aria-label', 'Open navigation');
        if (moveFocus) {
            $('#burger').trigger('focus');
        }
    };

    const openMobileMenu = function () {
        $('.mobile-overlay').css('display', 'block').animate({opacity:1}, 100);
        $('#mobile-menu').animate({'left':'0px'}, 100, function () {
            $(this).find('.js-mobile-href').first().trigger('focus');
        }).attr('aria-hidden', 'false').removeAttr('inert');
        $('#burger')
            .attr('aria-expanded', 'true')
            .attr('aria-label', 'Close navigation');
    };

    $('#burger').on('click', function () {
        if ($(this).attr('aria-expanded') === 'true') {
            closeMobileMenu();
        }
        else {
            openMobileMenu();
        }
    });
    $('.mobile-overlay').on('click', function () {
        closeMobileMenu();
        $('#burger').trigger('focus');
    });
    $('#mobile-menu').on('click', function () {
        closeMobileMenu();
    });
    $('.js-mobile-href').on('click', function (event) {
        event.preventDefault();
        var id = $(this).data("go");
        $('.js-mobile-href').removeAttr('aria-current');
        $(this).attr('aria-current', 'page');
        $("html, body").animate({ scrollTop: $("#" + id).offset().top }, 500);
    });
    $(document).on('keydown', function (event) {
        if (event.key === 'Escape' && $('#burger').attr('aria-expanded') === 'true') {
            closeMobileMenu();
            $('#burger').trigger('focus');
        }
    });

});

const setMobile = function () {
    if ($(window).width() <= 991 || $(window).height() <= 630) {
        isMobile = 1;
    }
    else {
        isMobile = 0;
    }

    //set the mobile page height to just right
    let height = $(window).height()-$('footer').height()-$('nav').height();
    height = height < 500 ? 500 : height;
    $('.page-wrapper').css('height', height);
}

const triggerPageRotation = function () {

    var canScroll = 1;

    $('#inputarea')
        .on('mouseenter', function(){
            canScroll = 0;
        })
        .on('mouseleave', function(){
            canScroll = 1;
        });

    $('#outputarea')
        .on('mouseenter', function(){
            canScroll = 0;
        })
        .on('mouseleave', function(){
            canScroll = 1;
        });

    $(window).on('mousewheel', function(e) {
        if (canScroll === 1) {
            if (e.originalEvent.wheelDelta >= 0) {
                forceScroll(1);
            }
            else {
                forceScroll(-1);
            }
        }
    });

    $(document).on('keydown', function(e) {
        if ($('#inputarea').prop('selectionStart') === 0 && $('#outputarea').prop('selectionStart') === 0) {
            switch(e.which) {
                case 37: // left
                    forceScroll(1);
                    break;

                case 38: // up
                    forceScroll(1);
                    break;

                case 39: // right
                    forceScroll(-1);
                    break;

                case 40: // down
                    forceScroll(-1);
                    break;

                default: return; // exit this handler for other keys
            }
            e.preventDefault(); // prevent the default action (scroll / move caret)
        }
    });
};

const forceScroll = function (upordown) {
    let moved = 0;
    if (canScrollMore === 1) {
        canScrollMore = 0;
        $('.js-href').each(function (i) {

            if (i === pageCurrent - upordown && moved === 0) {
                $(this).trigger('click');
                moved = 1;
            }
        });
        setTimeout(function () {
            canScrollMore = 1;
        }, 250);
    }
};

const updatePages = function () {
    $('.page-wrapper').each(function(i) {
        if (isMobile === 0)
            $(pageArray[i]).css('transform', 'translateX(' + pagePosition[i] + '%)');
        else
            $(pageArray[i]).css('transform', '');
    });
};

const buttonsInit = function () {
    //reset the scroll so the pagination works always when resized
    pageCurrent = 0;

    $('.page-wrapper')
    //count pages
        .each(function(i) {

            if (isMobile === 0) {
                $('#js-pages-wrapper').css('width', 100 * (i + 1) + '%');
                pageWidth = 100 / (i + 1);
            }
            else {
                $('#js-pages-wrapper').css('width', '');
            }
        })
    //and transform them
        .each(function(i) {

            pageArray[i] = '#page' + i;
            pagePosition[i] = 100 * i;

            if (isMobile === 0) {
                $(pageArray[i])
                    .css('transform', 'translateX(' + pagePosition[i] + '%)')
                    .css('width', pageWidth + '%')
                    .css('float', 'left');
            }
            else {
                $(pageArray[i])
                    .css('transform', '')
                    .css('width', '')
                    .css('float', '');
            }
        });

    $('.js-href')
    //Make first one already highlighted on start
        .each(function(i) {

            if(i === 0)
                $(this).children('.hr').addClass('underline').fadeIn();

            else
                $(this).children('.hr').addClass('underline').fadeOut();
        })
    //Make every button clickable
        .each(function(i) {

            $(this).on('click', function(event){
                event.preventDefault();

                if( pageCurrent !== i) {
                    $('.js-href')
                        .removeAttr('aria-current')
                        .children('.hr')
                        .fadeOut();
                    $(this)
                        .attr('aria-current', 'page')
                        .children('.hr')
                        .fadeIn();
                }

                while(pageCurrent !== i) {
                    if(pageCurrent > i) {//odejmujemy
                        $('.page-wrapper').each(function (i, obj) {
                            pagePosition[i] += 200;
                        });
                        updatePages();
                        pageCurrent--;
                    }
                    else if(pageCurrent < i) {//dodajemy
                        $('.page-wrapper').each(function (i, obj) {
                            pagePosition[i] -= 200;
                        });
                        updatePages();
                        pageCurrent++;
                    }
                }


            });
        });
};

const countdownInit = function () {

    $('footer').on('mouseenter', function () {
        $('#js-joke').css('animation', 'fade-in 0.5s ease-out forwards');
    });
    setInterval(countdownWork, 1, '#countdown');
};

const countdownWork = function (cssClass) {

    let countdownID = $(cssClass);
    let countdownContent = countdownID.text().toString();

    countdownContent = parseInt(countdownContent, 2);
    countdownContent = (countdownContent - 1).toString(2);

    //reset when countdown ends
    if(countdownContent < 0){
        countdownID.text('1111111111111111111');
        return;
    }

    //add leading zeros for prettiness
    while(countdownContent.length < 19) {
        countdownContent = '0' + countdownContent;
    }

    countdownID.text(countdownContent);
};

const triggerCompression = function (bzip2) {

    $('#bzip2')
        .on('click', function(){
            var text = $('#inputarea').val().trim();
            if (text !== '') {
                if (isStringBase64(text)) {
                    $('#outputarea').val(bzip2.decompress(text));
                    $('#compression-status').text('Decompression complete.');
                }
                else
                    try {
                        $('#outputarea').val(bzip2.compress(text));
                        $('#compression-status').text('Compression complete.');
                    }
                    catch (e) {
                        $('#outputarea').val('Something went wrong! You probably tried to decompress an invalid base64 string');
                        $('#compression-status').text('Compression failed.');
                    }
            }
        });
    $('#inputarea')
        .on('input propertychange', function() {
            if (this.value !== '')
                $('#bzip2').addClass('underline');
            else
                $('#bzip2').removeClass('underline');
            if (isStringBase64(this.value) && this.value !== '')
                $('#bzip2').text('decompress').attr('aria-label', 'Decompress input');
            else
                $('#bzip2').text('compress').attr('aria-label', 'Compress input');
        });

};

const isStringBase64 = function (string) {
    try {
        return Base64.encode(Base64.decode(string)) === string;
    }
    catch (e) {
        return false;
    }
};