// Аналитика (GTM) загружается только после согласия посетителя
(function () {
    const CONSENT_KEY = 'cookieConsent'; // 'granted' | 'denied'
    let isLoaded = false;

    function getConsent() {
        try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
    }

    function loadAnalytics() {
        if (isLoaded) return;
        if (document.cookie.includes('is_developer=true')) {
            console.log("🛠 GTM заблокирован (Режим разработчика)");
            return;
        }
        isLoaded = true;
        (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
        new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
        j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
        'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
        })(window,document,'script','dataLayer','GTM-5RXB4M6P');
    }

    window.siteAnalytics = {
        getConsent,
        isLoaded: () => isLoaded,
        setConsent(value) {
            try { localStorage.setItem(CONSENT_KEY, value); } catch { /* хранилище недоступно */ }
            if (value === 'granted') loadAnalytics();
        }
    };

    if (getConsent() === 'granted') loadAnalytics();
})();
