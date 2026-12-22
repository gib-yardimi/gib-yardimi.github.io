// data/materyaller.json ve data/konular.json dosyalarını okur, bir dersin materyallerini sınıf > seviye > konu sırasıyla listeler.
// Aynı sınıfın SL ve HL materyalleri ayrı bölümlerde gösterilir.
// Kullanım: <div data-materyaller data-ders="kimya"></div>
// Yazılar sayfanın diline (<html lang>) göre seçilir.
(function () {
  "use strict";

  var DERSLER = ["kimya", "biyoloji", "fizik", "matematik"];
  var SEVIYELER = ["SL", "HL"];
  var ALANLAR = ["sinif", "seviye", "konu"]; // Filtrelerin sırası
  var YAZILAR = {
    de: {
      sinif: "Klasse", seviye: "Niveau", konu: "Thema", tumu: "Alle", filtre: "Materialien filtern", ornek: "Beispieleintrag",
      sinifAdi: function (s) { return s + ". Klasse"; },
      sayi: function (n) { return n === 1 ? "1 Material" : n + " Materialien"; },
      bos: "Noch leer. Hier kommt Material hin.",
      bosKonu: "Noch kein Material.",
      yuklenemedi: "Die Materialliste konnte nicht geladen werden."
    },
    en: {
      sinif: "Grade", seviye: "Level", konu: "Topic", tumu: "All", filtre: "Filter materials", ornek: "Sample entry",
      sinifAdi: function (s) { return "Grade " + s; },
      sayi: function (n) { return n === 1 ? "1 material" : n + " materials"; },
      bos: "Still empty. Materials will go here.",
      bosKonu: "No materials yet.",
      yuklenemedi: "The list of materials could not be loaded."
    }
  };
  var YAZI = YAZILAR[document.documentElement.lang] || YAZILAR.en;
  var VERI_KLASORU = new URL("../data/", document.currentScript.src);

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

  var SEVIYE_HATASI = "seviye şunlardan biri olmalı: " + SEVIYELER.join(", ");

  // Seviye alanı olmayan kayıtlar, bu alan eklenmeden önce girilen HL kayıtlarıdır.
  function seviyesi(kayit) {
    return metin(kayit.seviye).toUpperCase() || "HL";
  }

  // Konu kaydını, materyali olmayan bir satır olarak hazırlar. Böylece boş konular da listede görünür.
  function konuHazirla(kayit) {
    if (!kayit || typeof kayit !== "object") return { hata: "kayıt { } içinde yazılmalı" };
    var k = { ders: metin(kayit.ders), sinif: metin(kayit.sinif), seviye: seviyesi(kayit), konu: metin(kayit.konu), bosKonu: true };
    var eksik = ["ders", "sinif", "konu"].filter(function (a) { return !k[a]; });
    if (eksik.length) return { hata: "eksik alan: " + eksik.join(", ") };
    if (SEVIYELER.indexOf(k.seviye) === -1) return { hata: SEVIYE_HATASI };
    return k;
  }

  // Kaydı düzenler; bir sorun varsa { hata: "..." } döndürür.
  function hazirla(kayit) {
    if (!kayit || typeof kayit !== "object") return { hata: "kayıt { } içinde yazılmalı" };
    var m = {
      ders: metin(kayit.ders),
      sinif: metin(kayit.sinif),
      seviye: seviyesi(kayit),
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
    if (SEVIYELER.indexOf(m.seviye) === -1) return { hata: SEVIYE_HATASI };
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
      SEVIYELER.forEach(function (seviye) {
        var bolumdekiler = materyaller.filter(function (m) { return m.sinif === sinif && m.seviye === seviye; });
        if (!bolumdekiler.length) return;
        var konular = el("div", {});
        benzersiz(bolumdekiler, "konu").sort(sirala).forEach(function (konu) {
          var konudakiler = bolumdekiler.filter(function (m) { return m.konu === konu && !m.bosKonu; });
          var ul = el("ul", { "class": "materials" });
          konudakiler.forEach(function (m) {
            var a = el("a", { href: m.link, target: "_blank", rel: "noopener noreferrer", text: m.baslik });
            var li = el("li", {}, [a]);
            if (m.ornek) li.append(" ", el("span", { "class": "mat-ornek", text: YAZI.ornek }));
            ul.appendChild(li);
          });
          konular.appendChild(el("section", { "class": "mat-konu", "data-konu": konu }, [
            el("h3", { text: konu }),
            konudakiler.length ? ul : el("p", { "class": "mat-durum", text: YAZI.bosKonu })
          ]));
        });
        parca.appendChild(el("section", { "class": "group", "data-sinif": sinif, "data-seviye": seviye }, [
          el("h2", { text: sinifAdi(sinif) + " " + seviye }),
          konular
        ]));
      });
    });
    return parca;
  }

  function kur(kutu, tumMateryaller, hatalar) {
    var materyaller = tumMateryaller.filter(function (m) { return m.ders === kutu.getAttribute("data-ders"); });
    // Seçimler adres çubuğuna yazılır, böylece bir sınıfın veya konunun linki paylaşılabilir.
    var sorgu = new URLSearchParams(location.search);
    var secim = {};
    ALANLAR.forEach(function (alan) { secim[alan] = sorgu.get(alan) || ""; });

    var kutular = {};
    var form = el("form", { "class": "mat-filtre", "aria-label": YAZI.filtre });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    ALANLAR.forEach(function (alan) {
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
      var degerler = alan === "seviye" ? SEVIYELER : benzersiz(liste, alan).sort(sirala);
      // Sınıf veya seviye değişince artık bulunmayan konu seçimi temizlenir.
      if (degerler.indexOf(secim[alan]) === -1) secim[alan] = "";
      kutular[alan].replaceChildren(el("option", { value: "", text: YAZI.tumu }));
      degerler.forEach(function (d) {
        kutular[alan].appendChild(el("option", { value: d, text: yazi(d) }));
      });
      kutular[alan].value = secim[alan];
      return liste.filter(function (m) { return !secim[alan] || m[alan] === secim[alan]; });
    }

    function ciz() {
      var kalan = doldur("konu", doldur("seviye", doldur("sinif", materyaller, sinifAdi), String), String);
      durum.textContent = YAZI.sayi(kalan.filter(function (m) { return !m.bosKonu; }).length);
      sonuc.replaceChildren(kalan.length ? listele(kalan) : el("p", { "class": "empty", text: YAZI.bos }));

      var yeni = new URLSearchParams(location.search);
      ALANLAR.forEach(function (alan) {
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
        el("p", { text: "data klasöründeki bazı kayıtlar gösterilemedi:" }),
        el("ul", {}, hatalar.map(function (h) { return el("li", { text: h }); }))
      ]));
    }
  }

  function oku(dosya, hazirlayan) {
    return fetch(new URL(dosya, VERI_KLASORU), { cache: "no-cache" })
      .then(function (yanit) {
        if (!yanit.ok) throw new Error("HTTP " + yanit.status);
        return yanit.json();
      })
      .then(function (liste) {
        if (!Array.isArray(liste)) throw new Error("Liste [ ile başlamalı");
        var sonuc = { kayitlar: [], hatalar: [] };
        liste.forEach(function (kayit, i) {
          var k = hazirlayan(kayit);
          if (k.hata) sonuc.hatalar.push(dosya + ", " + (i + 1) + ". kayıt: " + k.hata);
          else sonuc.kayitlar.push(k);
        });
        return sonuc;
      })
      .catch(function (hata) { throw new Error(dosya + ": " + hata.message); });
  }

  function baslat() {
    var yerler = Array.from(document.querySelectorAll("[data-materyaller]"));
    if (!yerler.length) return;
    Promise.all([oku("materyaller.json", hazirla), oku("konular.json", konuHazirla)])
      .then(function (s) {
        var materyaller = s[0].kayitlar.concat(s[1].kayitlar), hatalar = s[0].hatalar.concat(s[1].hatalar);
        yerler.forEach(function (kutu) { kur(kutu, materyaller, hatalar); });
      })
      .catch(function (hata) {
        console.error(hata);
        yerler.forEach(function (kutu) {
          kutu.replaceChildren(el("div", { "class": "mat-hata" }, [
            el("p", { text: YAZI.yuklenemedi }),
            el("p", { lang: "tr", text: "data klasöründeki dosyalarda bir yazım hatası olabilir: " + hata.message })
          ]));
        });
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", baslat);
  else baslat();
})();
