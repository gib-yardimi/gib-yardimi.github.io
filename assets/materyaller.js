// data/materyaller.json dosyasını okur ve bir dersin materyallerini sınıf > konu sırasıyla listeler.
// Kullanım: <div data-materyaller data-ders="kimya"></div>
// Yazılar sayfanın diline (<html lang>) göre seçilir.
(function () {
  "use strict";

  var DERSLER = ["kimya", "biyoloji", "fizik"];
  var YAZILAR = {
    de: {
      sinif: "Klasse", konu: "Thema", tumu: "Alle", filtre: "Materialien filtern", ornek: "Beispieleintrag",
      sinifAdi: function (s) { return s + ". Klasse"; },
      sayi: function (n) { return n === 1 ? "1 Material" : n + " Materialien"; },
      bos: "Noch leer. Hier kommt Material hin.",
      yuklenemedi: "Die Materialliste konnte nicht geladen werden."
    },
    en: {
      sinif: "Grade", konu: "Topic", tumu: "All", filtre: "Filter materials", ornek: "Sample entry",
      sinifAdi: function (s) { return "Grade " + s; },
      sayi: function (n) { return n === 1 ? "1 material" : n + " materials"; },
      bos: "Still empty. Materials will go here.",
      yuklenemedi: "The list of materials could not be loaded."
    }
  };
  var YAZI = YAZILAR[document.documentElement.lang] || YAZILAR.en;
  var VERI_ADRESI = new URL("../data/materyaller.json", document.currentScript.src);

  function el(etiket, ozellikler, cocuklar) {
    var dugum = document.createElement(etiket);
    Object.keys(ozellikler || {}).forEach(function (ad) {
      if (ad === "text") dugum.textContent = ozellikler[ad];
      else dugum.setAttribute(ad, ozellikler[ad]);
    });
    (cocuklar || []).forEach(function (c) { dugum.appendChild(c); });
    return dugum;
  }

  function metin(deger) {
    return deger === undefined || deger === null ? "" : String(deger).trim();
  }

  function sirala(a, b) {
    return a.localeCompare(b, document.documentElement.lang, { numeric: true });
  }

  function benzersiz(liste, alan) {
    return Array.from(new Set(liste.map(function (m) { return m[alan]; })));
  }

  // Kaydı düzenler; bir sorun varsa { hata: "..." } döndürür.
  function hazirla(kayit) {
    if (!kayit || typeof kayit !== "object") return { hata: "kayıt { } içinde yazılmalı" };
    var m = {
      ders: metin(kayit.ders),
      sinif: metin(kayit.sinif),
      konu: metin(kayit.konu),
      baslik: metin(kayit.baslik),
      link: metin(kayit.link),
      ornek: kayit.ornek === true
    };
    var eksik = ["ders", "sinif", "konu", "baslik", "link"].filter(function (a) { return !m[a]; });
    if (eksik.length) return { hata: "eksik alan: " + eksik.join(", ") };
    if (DERSLER.indexOf(m.ders) === -1) {
      return { hata: "ders şunlardan biri olmalı: " + DERSLER.join(", ") };
    }
    var adres;
    try { adres = new URL(m.link, document.baseURI); } catch (e) { return { hata: "link geçersiz" }; }
    if (adres.protocol !== "https:" && adres.origin !== location.origin) {
      return { hata: "link https:// ile başlamalı" };
    }
    if (adres.hostname === "classroom.google.com") {
      return { hata: "Google Classroom linki yerine dosyanın kendi linki kullanılmalı" };
    }
    m.link = adres.href;
    return m;
  }

  function sinifAdi(sinif) {
    return /^\d+$/.test(sinif) ? YAZI.sinifAdi(sinif) : sinif;
  }

  function listele(materyaller) {
    var parca = document.createDocumentFragment();
    benzersiz(materyaller, "sinif").sort(sirala).forEach(function (sinif) {
      var siniftakiler = materyaller.filter(function (m) { return m.sinif === sinif; });
      var konular = el("div", {});
      benzersiz(siniftakiler, "konu").sort(sirala).forEach(function (konu) {
        var ul = el("ul", { "class": "materials" });
        siniftakiler.filter(function (m) { return m.konu === konu; }).forEach(function (m) {
          var a = el("a", { href: m.link, target: "_blank", rel: "noopener noreferrer", text: m.baslik });
          var li = el("li", {}, [a]);
          if (m.ornek) li.append(" ", el("span", { "class": "mat-ornek", text: YAZI.ornek }));
          ul.appendChild(li);
        });
        konular.appendChild(el("section", { "class": "mat-konu", "data-konu": konu }, [el("h3", { text: konu }), ul]));
      });
      parca.appendChild(el("section", { "class": "group", "data-sinif": sinif }, [
        el("h2", { text: sinifAdi(sinif) }),
        konular
      ]));
    });
    return parca;
  }

  function kur(kutu, tumMateryaller, hatalar) {
    var materyaller = tumMateryaller.filter(function (m) { return m.ders === kutu.getAttribute("data-ders"); });
    // Seçimler adres çubuğuna yazılır, böylece bir sınıfın veya konunun linki paylaşılabilir.
    var sorgu = new URLSearchParams(location.search);
    var secim = { sinif: sorgu.get("sinif") || "", konu: sorgu.get("konu") || "" };

    var kutular = {};
    var form = el("form", { "class": "mat-filtre", "aria-label": YAZI.filtre });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    ["sinif", "konu"].forEach(function (alan) {
      var select = el("select", { name: alan });
      select.addEventListener("change", function () {
        secim[alan] = select.value;
        ciz();
      });
      kutular[alan] = select;
      form.appendChild(el("label", {}, [el("span", { text: YAZI[alan] }), select]));
    });

    var durum = el("p", { "class": "mat-durum", role: "status" });
    var sonuc = el("div", {});

    function doldur(alan, liste, yazi) {
      var degerler = benzersiz(liste, alan).sort(sirala);
      // Sınıf değişince artık bulunmayan konu seçimi temizlenir.
      if (degerler.indexOf(secim[alan]) === -1) secim[alan] = "";
      kutular[alan].replaceChildren(el("option", { value: "", text: YAZI.tumu }));
      degerler.forEach(function (d) {
        kutular[alan].appendChild(el("option", { value: d, text: yazi(d) }));
      });
      kutular[alan].value = secim[alan];
      return liste.filter(function (m) { return !secim[alan] || m[alan] === secim[alan]; });
    }

    function ciz() {
      var kalan = doldur("konu", doldur("sinif", materyaller, sinifAdi), String);
      durum.textContent = YAZI.sayi(kalan.length);
      sonuc.replaceChildren(listele(kalan));

      var yeni = new URLSearchParams(location.search);
      ["sinif", "konu"].forEach(function (alan) {
        if (secim[alan]) yeni.set(alan, secim[alan]); else yeni.delete(alan);
      });
      var s = yeni.toString();
      history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash);
    }

    if (materyaller.length) {
      kutu.replaceChildren(form, durum, sonuc);
      ciz();
    } else {
      kutu.replaceChildren(el("p", { "class": "empty", text: YAZI.bos }));
    }
    if (hatalar.length) {
      kutu.appendChild(el("div", { "class": "mat-hata", lang: "tr" }, [
        el("p", { text: "Bazı kayıtlar gösterilemedi (data/materyaller.json):" }),
        el("ul", {}, hatalar.map(function (h) { return el("li", { text: h }); }))
      ]));
    }
  }

  function baslat() {
    var yerler = Array.from(document.querySelectorAll("[data-materyaller]"));
    if (!yerler.length) return;
    fetch(VERI_ADRESI, { cache: "no-cache" })
      .then(function (yanit) {
        if (!yanit.ok) throw new Error("HTTP " + yanit.status);
        return yanit.json();
      })
      .then(function (kayitlar) {
        if (!Array.isArray(kayitlar)) throw new Error("Liste [ ile başlamalı");
        var materyaller = [], hatalar = [];
        kayitlar.forEach(function (kayit, i) {
          var m = hazirla(kayit);
          if (m.hata) hatalar.push((i + 1) + ". kayıt: " + m.hata);
          else materyaller.push(m);
        });
        yerler.forEach(function (kutu) { kur(kutu, materyaller, hatalar); });
      })
      .catch(function (hata) {
        console.error(hata);
        yerler.forEach(function (kutu) {
          kutu.replaceChildren(el("div", { "class": "mat-hata" }, [
            el("p", { text: YAZI.yuklenemedi }),
            el("p", { lang: "tr", text: "data/materyaller.json dosyasında bir yazım hatası olabilir: " + hata.message })
          ]));
        });
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", baslat);
  else baslat();
})();
