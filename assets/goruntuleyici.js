// Materyal listesindeki dosyaları siteden ayrılmadan bir pencerede açar.
// PDF, resim ve Google Drive / Dokümanlar linkleri desteklenir; diğer linkler eskisi gibi yeni sekmede açılır.
(function () {
  "use strict";

  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;

  var YAZILAR = {
    de: {
      kapat: "Schließen", yeniSekme: "In neuem Tab öffnen", yukleniyor: "Wird geladen …",
      buyut: "Vergrößern", kucult: "Verkleinern",
      sayfa: function (n, t) { return "Seite " + n + " von " + t; },
      hata: "Die Datei kann hier nicht angezeigt werden. Öffne sie in einem neuen Tab."
    },
    en: {
      kapat: "Close", yeniSekme: "Open in new tab", yukleniyor: "Loading…",
      buyut: "Zoom in", kucult: "Zoom out",
      sayfa: function (n, t) { return "Page " + n + " of " + t; },
      hata: "This file can't be shown here. Open it in a new tab."
    }
  };
  var YAZI = YAZILAR[document.documentElement.lang] || YAZILAR.en;
  var PDFJS = new URL("pdfjs/", document.currentScript.src).href;
  var EN_COK_PIKSEL = 8e6; // Telefonlarda daha büyük tuvaller boş çıkabiliyor.

  function el(etiket, ozellikler, cocuklar) {
    var dugum = document.createElement(etiket);
    Object.keys(ozellikler || {}).forEach(function (ad) {
      if (ad === "text") dugum.textContent = ozellikler[ad];
      else dugum.setAttribute(ad, ozellikler[ad]);
    });
    (cocuklar || []).forEach(function (c) { dugum.appendChild(c); });
    return dugum;
  }

  // Google linkini, sayfa içine gömülebilen önizleme linkine çevirir.
  function googleOnizleme(adres) {
    var kimlik, onizleme;
    if (adres.hostname === "drive.google.com") {
      var klasor = adres.pathname.match(/\/folders\/([\w-]{15,})/);
      if (klasor) {
        onizleme = new URL("https://drive.google.com/embeddedfolderview");
        onizleme.searchParams.set("id", klasor[1]);
        onizleme.hash = "list";
      } else {
        var dosya = adres.pathname.match(/\/d\/([\w-]{15,})/);
        kimlik = dosya ? dosya[1] : /\/(open|uc)$/.test(adres.pathname) && adres.searchParams.get("id");
        if (!kimlik) return null;
        onizleme = new URL("https://drive.google.com/file/d/" + encodeURIComponent(kimlik) + "/preview");
      }
    } else if (adres.hostname === "docs.google.com") {
      var belge = adres.pathname.match(/\/(document|presentation|spreadsheets)\/(?:u\/\d+\/)?d\/([\w-]{15,})/);
      if (!belge) return null;
      onizleme = new URL("https://docs.google.com/" + belge[1] + "/d/" + belge[2] + "/preview");
    } else {
      return null;
    }
    var anahtar = adres.searchParams.get("resourcekey");
    if (anahtar) onizleme.searchParams.set("resourcekey", anahtar);
    return onizleme.href;
  }

  // { tur, adres } döndürür; dosya site içinde açılamıyorsa null.
  function coz(link) {
    var adres = new URL(link);
    var google = googleOnizleme(adres);
    if (google) return { tur: "cerceve", adres: google };
    if (/\.pdf$/i.test(adres.pathname)) return { tur: "pdf", adres: adres.href };
    if (/\.(png|jpe?g|gif|webp|svg)$/i.test(adres.pathname)) return { tur: "resim", adres: adres.href };
    return null;
  }

  var baslik = el("h2", { id: "gor-baslik" });
  var araclar = el("div", { "class": "gor-araclar" });
  var disari = el("a", { target: "_blank", rel: "noopener noreferrer", text: YAZI.yeniSekme });
  var kapat = el("button", { type: "button", "class": "gor-kapat", text: YAZI.kapat });
  var govde = el("div", { "class": "gor-govde", tabindex: "0", role: "region", "aria-labelledby": "gor-baslik" });
  var pencere = el("dialog", { "class": "gor", "aria-labelledby": "gor-baslik" }, [
    el("div", { "class": "gor-ust" }, [baslik, araclar, disari, kapat]),
    govde
  ]);
  var temizle = null; // Açık PDF'i kapatan işlev

  function mesaj(yazi) {
    return el("p", { "class": "gor-mesaj", role: "status", text: yazi });
  }

  function hataGoster() {
    araclar.replaceChildren();
    govde.replaceChildren(mesaj(YAZI.hata));
  }

  function cerceveAc(adres, ad) {
    var cerceve = el("iframe", { src: adres, title: ad, allow: "fullscreen" });
    var bekle = mesaj(YAZI.yukleniyor);
    cerceve.addEventListener("load", function () { bekle.remove(); });
    govde.replaceChildren(bekle, cerceve);
  }

  function resimAc(adres, ad) {
    var resim = el("img", { alt: ad });
    var bekle = mesaj(YAZI.yukleniyor);
    resim.addEventListener("load", function () { bekle.remove(); });
    resim.addEventListener("error", function () { if (resim.isConnected) hataGoster(); });
    resim.src = adres;
    govde.replaceChildren(bekle, resim);
  }

  // Bilgisayarda tarayıcının kendi PDF görüntüleyicisi kullanılır (arama, yazdırma, yakınlaştırma).
  // Telefon ve tabletler sayfa içinde PDF'i hiç veya tam gösteremediği için orada pdf.js çizer.
  function pdfAc(adres, ad) {
    if (navigator.pdfViewerEnabled && !navigator.maxTouchPoints) cerceveAc(adres, ad);
    else pdfCiz(adres);
  }

  function pdfCiz(adres) {
    var kapandi = false, yukleme = null, gozcu = null;
    govde.replaceChildren(mesaj(YAZI.yukleniyor));
    temizle = function () {
      kapandi = true;
      if (gozcu) gozcu.disconnect();
      if (yukleme) yukleme.destroy();
    };

    import(PDFJS + "pdf.min.mjs").then(function (pdfjs) {
      if (kapandi) return null;
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
      yukleme = pdfjs.getDocument({
        url: adres,
        standardFontDataUrl: PDFJS + "standard_fonts/",
        wasmUrl: PDFJS + "wasm/"
      });
      return yukleme.promise;
    }).then(function (pdf) {
      if (!pdf || kapandi) return null;
      return pdf.getPage(1).then(function (ilk) {
        if (!kapandi) sayfalariKur(pdf, ilk.getViewport({ scale: 1 }));
      });
    }).catch(function (hata) {
      if (kapandi) return;
      console.error(hata);
      hataGoster();
    });

    function sayfalariKur(pdf, ilkBoyut) {
      var yakinlik = 1;
      var liste = el("div", { "class": "gor-sayfalar" });
      var sayfalar = [];
      for (var n = 1; n <= pdf.numPages; n++) {
        var kutu = el("div", { "class": "gor-sayfa", role: "img", "aria-label": YAZI.sayfa(n, pdf.numPages) });
        kutu.style.aspectRatio = ilkBoyut.width + " / " + ilkBoyut.height;
        sayfalar.push({ no: n, kutu: kutu, gorunur: false, is: null, sira: 0 });
        liste.appendChild(kutu);
      }

      function bosalt(s) {
        s.sira++;
        if (s.is) s.is.cancel();
        s.is = null;
      }

      function ciz(s) {
        bosalt(s);
        var sira = s.sira;
        pdf.getPage(s.no).then(function (sayfa) {
          if (kapandi || sira !== s.sira) return null;
          var boyut = sayfa.getViewport({ scale: 1 });
          s.kutu.style.aspectRatio = boyut.width + " / " + boyut.height;
          var olcek = s.kutu.clientWidth / boyut.width * (window.devicePixelRatio || 1);
          olcek = Math.min(olcek, Math.sqrt(EN_COK_PIKSEL / (boyut.width * boyut.height)));
          var gorunum = sayfa.getViewport({ scale: olcek });
          var tuval = el("canvas", { width: Math.floor(gorunum.width), height: Math.floor(gorunum.height) });
          s.is = sayfa.render({ canvas: tuval, viewport: gorunum });
          return s.is.promise.then(function () {
            if (sira === s.sira) s.kutu.replaceChildren(tuval);
          });
        }).catch(function (hata) {
          if (kapandi || sira !== s.sira) return;
          console.error(hata);
          s.kutu.replaceChildren(mesaj(YAZI.hata));
        });
      }

      // Yalnızca ekrana yakın sayfalar çizilir, uzaklaşanlar bellekten silinir.
      gozcu = new IntersectionObserver(function (kayitlar) {
        kayitlar.forEach(function (k) {
          var s = sayfalar[Array.prototype.indexOf.call(liste.children, k.target)];
          s.gorunur = k.isIntersecting;
          if (s.gorunur) ciz(s);
          else { bosalt(s); s.kutu.replaceChildren(); }
        });
      }, { root: govde, rootMargin: "100% 0px" });

      function yakinlastir(yeni) {
        var oran = govde.scrollHeight ? govde.scrollTop / govde.scrollHeight : 0;
        yakinlik = Math.min(3, Math.max(1, yeni));
        liste.style.width = yakinlik * 100 + "%";
        govde.scrollTop = oran * govde.scrollHeight;
        kucult.disabled = yakinlik === 1;
        buyut.disabled = yakinlik === 3;
        sayfalar.forEach(function (s) { if (s.gorunur) ciz(s); });
      }

      var kucult = el("button", { type: "button", "aria-label": YAZI.kucult, text: "−" });
      var buyut = el("button", { type: "button", "aria-label": YAZI.buyut, text: "+" });
      kucult.addEventListener("click", function () { yakinlastir(yakinlik - 0.5); });
      buyut.addEventListener("click", function () { yakinlastir(yakinlik + 0.5); });
      kucult.disabled = true;

      araclar.replaceChildren(kucult, buyut);
      govde.replaceChildren(liste);
      sayfalar.forEach(function (s) { gozcu.observe(s.kutu); });
    }
  }

  function ac(dosya, link, ad) {
    baslik.textContent = ad;
    disari.href = link;
    if (!pencere.isConnected) document.body.appendChild(pencere);
    pencere.showModal();
    document.documentElement.classList.add("gor-acik");
    // Telefonun geri tuşu siteden çıkmasın, pencereyi kapatsın.
    history.pushState({ goruntuleyici: true }, "");
    if (dosya.tur === "pdf") pdfAc(dosya.adres, ad);
    else if (dosya.tur === "resim") resimAc(dosya.adres, ad);
    else cerceveAc(dosya.adres, ad);
    govde.scrollTop = 0;
  }

  kapat.addEventListener("click", function () { pencere.close(); });
  pencere.addEventListener("click", function (e) { if (e.target === pencere) pencere.close(); });
  pencere.addEventListener("close", function () {
    if (temizle) temizle();
    temizle = null;
    araclar.replaceChildren();
    govde.replaceChildren();
    document.documentElement.classList.remove("gor-acik");
    if (history.state && history.state.goruntuleyici) history.back();
  });
  window.addEventListener("popstate", function () { if (pencere.open) pencere.close(); });

  document.addEventListener("click", function (e) {
    // Ctrl, Shift veya orta tuşla tıklayan kişi yeni sekme istiyordur.
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest("[data-materyaller] .materials a");
    var dosya = a && coz(a.href);
    if (!dosya) return;
    e.preventDefault();
    ac(dosya, a.href, a.textContent);
  });
})();
