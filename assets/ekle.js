// Konu ve materyal ekleme ve silme sayfası (ekle.html).
// Yönetici giriş yaptıysa kayıtlar, girilen GitHub anahtarıyla doğrudan depoya yazılır.
// Giriş yapılmadıysa ekleme isteği, anahtarı gizli tutan SUNUCU koduna (sunucu/Kod.gs) gönderilir.
// Dosya ve data/materyaller.json aynı commit içinde değişir, böylece yarım kalmış kayıt oluşmaz.
(function () {
  "use strict";

  // sunucu/Kod.gs dağıtımının /exec ile biten adresi. Boşsa ekleme için de giriş gerekir.
  var SUNUCU = "https://script.google.com/macros/s/AKfycbxO3cRRIhLBdcFVpfMnPMVgaJxc8lA_6-vH6dxmDntDFF2se4kuD_oshFmSBJVvXA4t/exec";
  var DEPO = "https://api.github.com/repos/gib-yardimi/gib-yardimi.github.io";
  var DAL = "main";
  var YONETICI = "gib-yardimi"; // Silme bölümü yalnızca bu hesapta görünür.
  var LISTE = "data/materyaller.json";
  var KONULAR = "data/konular.json";
  var ORNEK_DOSYA = "dosyalar/ornek.pdf";
  var EN_BUYUK_MB = 25;
  var MISAFIR_EN_BUYUK_MB = 15; // sunucu/Kod.gs içindeki EN_BUYUK ile aynı olmalı
  // SVG bilerek yok: içinde kod çalışabilir ve bu sayfadaki anahtara ulaşabilir.
  var UZANTILAR = ["pdf", "png", "jpg", "jpeg", "gif", "webp"];
  var SAKLAMA = "gib-materyal-anahtari";

  function al(id) { return document.getElementById(id); }

  var anahtar = "";
  var kullanici = null;
  var veri = { liste: [], konular: [] };

  function durum(yazi, tur) {
    var kutu = al("durum");
    kutu.hidden = !yazi;
    kutu.className = tur || "";
    kutu.textContent = yazi || "";
    if (yazi) kutu.scrollIntoView({ block: "nearest" });
    return kutu;
  }

  function Hata(yazi, kod) {
    var h = new Error(yazi);
    h.kod = kod;
    return h;
  }

  function istek(adres, secenekler) {
    secenekler = secenekler || {};
    return fetch(adres, {
      method: secenekler.method || "GET",
      cache: "no-store",
      headers: {
        Accept: secenekler.accept || "application/vnd.github+json",
        Authorization: "Bearer " + anahtar,
        "X-GitHub-Api-Version": "2022-11-28"
      },
      body: secenekler.body ? JSON.stringify(secenekler.body) : undefined
    }).catch(function () {
      throw Hata("GitHub'a ulaşılamadı. İnternet bağlantını kontrol edip yeniden dene.");
    }).then(function (yanit) {
      if (yanit.ok) return yanit.json();
      if (yanit.status === 401) throw Hata("Anahtar geçersiz veya süresi dolmuş. Yeni bir anahtar oluştur.", 401);
      if (yanit.status === 403 || yanit.status === 404) {
        throw Hata("GitHub bu işleme izin vermedi. Anahtarda gib-yardimi.github.io deposunun seçili ve Contents izninin \"Read and write\" olduğunu kontrol et.", yanit.status);
      }
      throw Hata("GitHub bir hata döndürdü (" + yanit.status + "). Biraz sonra yeniden dene.", yanit.status);
    });
  }

  // Girişsiz ekleme isteğini gönderir. text/plain, tarayıcının Apps Script'in desteklemediği ön isteği yapmaması içindir.
  function sunucuyaGonder(govde) {
    return fetch(SUNUCU, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(govde)
    }).then(function (yanit) {
      if (!yanit.ok) throw new Error("HTTP " + yanit.status);
      return yanit.json();
    }).catch(function () {
      // İstek ulaşmış olabilir; aynı kaydın iki kez eklenmemesi için önce kontrol istenir.
      throw Hata("Sunucudan yanıt alınamadı. Yeniden denemeden önce bir iki dakika bekleyip ders sayfasında eklenip eklenmediğine bak.");
    }).then(function (sonuc) {
      if (sonuc.hata) throw Hata(sonuc.hata);
      return sonuc.kayit;
    });
  }

  function misafirKonuKaydet(konu) {
    return sunucuyaGonder(Object.assign({ islem: "konu" }, konu)).then(function (k) { veri.konular.push(k); });
  }

  function misafirMateryalKaydet(kayit, dosya) {
    return (dosya ? base64(dosya) : Promise.resolve(null)).then(function (icerik) {
      var govde = Object.assign({ islem: "materyal" }, kayit);
      if (dosya) govde.dosya = { ad: "dosya." + uzanti(dosya.name), icerik: icerik };
      return sunucuyaGonder(govde);
    }).then(function (k) { veri.liste.push(k); });
  }

  // Giriş yapılmadığında konu listesi sitenin kendi dosyalarından okunur.
  function siteVerisi() {
    return Promise.all(["materyaller", "konular"].map(function (ad) {
      return fetch("data/" + ad + ".json", { cache: "no-cache" }).then(function (yanit) {
        if (!yanit.ok) throw new Error("HTTP " + yanit.status);
        return yanit.json();
      });
    })).then(function (s) {
      if (kullanici) return;
      veri = { liste: s[0], konular: s[1] };
      konulariGoster();
    }).catch(function () {
      durum("Konular yüklenemedi. Sayfayı yenile.", "hata");
    });
  }

  // Dalın son halini ve o haldeki materyal listesini getirir.
  function sonHal() {
    return istek(DEPO + "/git/ref/heads/" + DAL).then(function (ref) {
      var sha = ref.object.sha;
      return Promise.all([
        istek(DEPO + "/git/commits/" + sha),
        istek(DEPO + "/contents/" + LISTE + "?ref=" + sha, { accept: "application/vnd.github.raw+json" }),
        istek(DEPO + "/contents/" + KONULAR + "?ref=" + sha, { accept: "application/vnd.github.raw+json" })
      ]).then(function (s) {
        if (!Array.isArray(s[1]) || !Array.isArray(s[2])) throw Hata("data klasöründeki listeler okunamadı.");
        return { commit: sha, agac: s[0].tree.sha, liste: s[1], konular: s[2] };
      });
    });
  }

  function base64(dosya) {
    return new Promise(function (tamam, olmadi) {
      var okuyucu = new FileReader();
      okuyucu.onload = function () { tamam(okuyucu.result.slice(okuyucu.result.indexOf(",") + 1)); };
      okuyucu.onerror = function () { olmadi(Hata("Dosya okunamadı.")); };
      okuyucu.readAsDataURL(dosya);
    });
  }

  function uzanti(ad) {
    var parca = ad.toLowerCase().match(/\.([a-z0-9]+)$/);
    return parca ? parca[1] : "";
  }

  // Dosya adı başlıktan üretilir; yüklenen dosyanın kendi adında kişisel bilgi olabilir.
  function dosyaAdi(kayit) {
    return [kayit.ders, kayit.sinif, kayit.seviye, kayit.baslik].join("-").toLowerCase()
      .replace(/ß/g, "ss").replace(/ı/g, "i")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  function bosYol(ad, uz, dolu) {
    var yol = "dosyalar/" + ad + "." + uz;
    for (var i = 2; dolu.indexOf(yol) !== -1; i++) yol = "dosyalar/" + ad + "-" + i + "." + uz;
    return yol;
  }

  // Seviye alanı olmayan kayıtlar, bu alan eklenmeden önce girilen HL kayıtlarıdır.
  // Bir dersin, sınıfın ve seviyenin konuları: eklenen konular ve materyallerde geçen konular.
  function konulari(kaynak, ders, sinif, seviye) {
    var adlar = kaynak.konular.concat(kaynak.liste).filter(function (k) {
      return k.ders === ders && String(k.sinif) === String(sinif) && seviyesi(k) === seviye && k.konu;
    }).map(function (k) { return String(k.konu).trim(); });
    return Array.from(new Set(adlar)).sort(function (a, b) { return a.localeCompare(b, "de", { numeric: true }); });
  }

  function json(liste) { return JSON.stringify(liste, null, 2) + "\n"; }

  // Değişikliği tek commit olarak yazar. hazirla(hal), { degisen: [...], liste, konular } döndürür.
  // Bu sırada depoya başka bir değişiklik geldiyse son hal üzerinden yeniden denenir.
  function yaz(mesaj, hazirla) {
    function dene(kalan) {
      return sonHal().then(function (hal) {
        return Promise.resolve(hazirla(hal)).then(function (yeni) {
          return istek(DEPO + "/git/trees", { method: "POST", body: { base_tree: hal.agac, tree: yeni.degisen } })
            .then(function (t) {
              return istek(DEPO + "/git/commits", {
                method: "POST",
                body: {
                  message: mesaj,
                  tree: t.sha,
                  parents: [hal.commit],
                  // Depo herkese açık olduğu için kişisel e-posta yerine GitHub'ın gizli adresi yazılır.
                  author: { name: kullanici.login, email: kullanici.id + "+" + kullanici.login + "@users.noreply.github.com" }
                }
              });
            })
            .then(function (c) {
              return istek(DEPO + "/git/refs/heads/" + DAL, { method: "PATCH", body: { sha: c.sha, force: false } });
            })
            .then(function () { veri = { liste: yeni.liste, konular: yeni.konular }; });
        });
      }).catch(function (h) {
        if ((h.kod === 409 || h.kod === 422) && kalan > 0) return dene(kalan - 1);
        throw h;
      });
    }
    return dene(2);
  }

  function konuKaydet(konu) {
    return yaz("Konu ekle: " + konu.konu, function (hal) {
      var ayni = konulari(hal, konu.ders, konu.sinif, konu.seviye).find(function (k) { return k.toLowerCase() === konu.konu.toLowerCase(); });
      if (ayni) throw Hata("\"" + ayni + "\" konusu bu sınıf ve seviyede zaten var.");
      var konular = hal.konular.concat(konu);
      return {
        liste: hal.liste,
        konular: konular,
        degisen: [{ path: KONULAR, mode: "100644", type: "blob", content: json(konular) }]
      };
    });
  }

  function materyalKaydet(kayit, dosya, ornekleriSil) {
    var blob = dosya
      ? base64(dosya).then(function (icerik) {
          return istek(DEPO + "/git/blobs", { method: "POST", body: { content: icerik, encoding: "base64" } });
        })
      : Promise.resolve(null);

    return blob.then(function (b) {
      return yaz("Materyal ekle: " + kayit.baslik, function (hal) {
        return istek(DEPO + "/git/trees/" + hal.agac + "?recursive=1").then(function (agac) {
          var dolu = agac.tree.map(function (d) { return d.path; });
          var degisen = [];
          var yeni = Object.assign({}, kayit);
          if (b) {
            yeni.link = bosYol(dosyaAdi(kayit), uzanti(dosya.name), dolu);
            degisen.push({ path: yeni.link, mode: "100644", type: "blob", sha: b.sha });
          }
          var liste = hal.liste.filter(function (k) { return !(ornekleriSil && k.ornek === true); }).concat(yeni);
          degisen.push({ path: LISTE, mode: "100644", type: "blob", content: json(liste) });
          var ornekKullaniliyor = liste.some(function (k) { return k.link === ORNEK_DOSYA; });
          if (ornekleriSil && !ornekKullaniliyor && dolu.indexOf(ORNEK_DOSYA) !== -1) {
            degisen.push({ path: ORNEK_DOSYA, mode: "100644", type: "blob", sha: null });
          }
          return { liste: liste, konular: hal.konular, degisen: degisen };
        });
      });
    });
  }

  function seviyesi(kayit) { return kayit.seviye || "HL"; }

  function ayniKonu(a, b) {
    return a.ders === b.ders && String(a.sinif) === String(b.sinif) && seviyesi(a) === seviyesi(b) &&
      String(a.konu).trim() === String(b.konu).trim();
  }

  function ayniMateryal(a, b) {
    return ayniKonu(a, b) && a.baslik === b.baslik && a.link === b.link;
  }

  // Silinen materyallerin, başka bir kayıtta kullanılmayan dosyalarını da siler.
  function silinecekDosyalar(hal, silinen, kalan) {
    return istek(DEPO + "/git/trees/" + hal.agac + "?recursive=1").then(function (agac) {
      return Array.from(new Set(silinen.map(function (m) { return m.link; }))).filter(function (yol) {
        return /^dosyalar\//.test(yol) &&
          !kalan.some(function (m) { return m.link === yol; }) &&
          agac.tree.some(function (d) { return d.path === yol; });
      }).map(function (yol) { return { path: yol, mode: "100644", type: "blob", sha: null }; });
    });
  }

  function materyalSil(materyal) {
    return yaz("Materyal sil: " + materyal.baslik, function (hal) {
      var sira = hal.liste.findIndex(function (m) { return ayniMateryal(m, materyal); });
      if (sira === -1) throw Hata("Bu materyal zaten silinmiş. Sayfayı yenile.");
      var liste = hal.liste.filter(function (m, i) { return i !== sira; });
      // Son materyali silinen konu, ayrıca silinene kadar listede boş olarak kalır.
      var konuVar = hal.konular.concat(liste).some(function (k) { return ayniKonu(k, materyal); });
      var konular = konuVar ? hal.konular : hal.konular.concat({
        ders: materyal.ders, sinif: materyal.sinif, seviye: seviyesi(materyal), konu: materyal.konu
      });
      return silinecekDosyalar(hal, [hal.liste[sira]], liste).then(function (degisen) {
        degisen.push({ path: LISTE, mode: "100644", type: "blob", content: json(liste) });
        if (!konuVar) degisen.push({ path: KONULAR, mode: "100644", type: "blob", content: json(konular) });
        return { liste: liste, konular: konular, degisen: degisen };
      });
    });
  }

  // adet: onay sorusunda gösterilen materyal sayısı. Arada yeni materyal eklendiyse silinmez.
  function konuSil(konu, adet) {
    return yaz("Konu sil: " + konu.konu, function (hal) {
      var silinen = hal.liste.filter(function (m) { return ayniKonu(m, konu); });
      var liste = hal.liste.filter(function (m) { return !ayniKonu(m, konu); });
      var konular = hal.konular.filter(function (k) { return !ayniKonu(k, konu); });
      if (!silinen.length && konular.length === hal.konular.length) throw Hata("Bu konu zaten silinmiş. Sayfayı yenile.");
      if (silinen.length !== adet) throw Hata("Bu konudaki materyaller değişmiş. Sayfayı yenileyip yeniden dene.");
      return silinecekDosyalar(hal, silinen, liste).then(function (degisen) {
        degisen.push({ path: LISTE, mode: "100644", type: "blob", content: json(liste) });
        degisen.push({ path: KONULAR, mode: "100644", type: "blob", content: json(konular) });
        return { liste: liste, konular: konular, degisen: degisen };
      });
    });
  }

  function secenek(deger, yazi) {
    var o = document.createElement("option");
    o.value = deger;
    o.textContent = yazi;
    return o;
  }

  // Materyal formundaki konu listesini seçilen derse, sınıfa ve seviyeye göre doldurur.
  function konulariGoster() {
    var ders = al("ders").value, sinif = al("sinif").value, seviye = al("seviye").value, onceki = al("konu").value;
    var secildi = ders && sinif && seviye;
    var konular = secildi ? konulari(veri, ders, sinif, seviye) : [];
    var ilk = !secildi ? "Önce ders, sınıf ve seviye seç" : konular.length ? "Seç" : "Burada henüz konu yok";
    al("konu").replaceChildren(secenek("", ilk));
    konular.forEach(function (k) { al("konu").append(secenek(k, k)); });
    al("konu").disabled = !konular.length;
    al("konu").value = konular.indexOf(onceki) === -1 ? "" : onceki;
    al("ornek-alani").hidden = !kullanici || !veri.liste.some(function (k) { return k.ornek === true; });
    if (al("ornek-alani").hidden) al("ornek-sil").checked = false;
  }

  function silSatiri(etiket, sinif, ad, dugmeYazisi, soru, sil) {
    var satir = document.createElement(etiket);
    satir.className = "satir " + sinif;
    var yazi = document.createElement(etiket === "li" ? "span" : "h3");
    yazi.textContent = ad;
    var dugme = document.createElement("button");
    dugme.type = "button";
    dugme.textContent = dugmeYazisi;
    dugme.setAttribute("aria-label", dugmeYazisi + ": " + ad);
    dugme.addEventListener("click", function () { silmeyiSor(ad, soru, sil); });
    satir.append(yazi, dugme);
    return satir;
  }

  function silmeListesiniGoster() {
    var kutu = al("silme-listesi");
    kutu.replaceChildren();
    Array.from(al("ders").options).slice(1).forEach(function (ders) {
      Array.from(al("sinif").options).slice(1).forEach(function (sinif) {
        ["SL", "HL"].forEach(function (seviye) {
          var konular = konulari(veri, ders.value, sinif.value, seviye);
          if (!konular.length) return;
          var baslik = document.createElement("h2");
          baslik.textContent = ders.textContent + ", " + sinif.textContent + " " + seviye;
          kutu.append(baslik);
          konular.forEach(function (ad) {
            var konu = { ders: ders.value, sinif: Number(sinif.value), seviye: seviye, konu: ad };
            var icindekiler = veri.liste.filter(function (m) { return ayniKonu(m, konu); });
            var soru = icindekiler.length
              ? "\"" + ad + "\" konusu ve içindeki " + icindekiler.length + " materyal silinsin mi?"
              : "\"" + ad + "\" konusu silinsin mi?";
            kutu.append(silSatiri("div", "konu-satiri", ad, "Konuyu sil", soru, function () {
              return konuSil(konu, icindekiler.length);
            }));
            var ul = document.createElement("ul");
            icindekiler.forEach(function (m) {
              ul.append(silSatiri("li", "", m.baslik, "Sil", "\"" + m.baslik + "\" silinsin mi?", function () { return materyalSil(m); }));
            });
            kutu.append(ul);
          });
        });
      });
    });
    if (!kutu.children.length) kutu.textContent = "Silinecek konu veya materyal yok.";
  }

  var onaylanan = null;

  function silmeyiSor(ad, soru, sil) {
    onaylanan = { ad: ad, sil: sil };
    al("sil-soru").textContent = soru;
    al("sil-onay").showModal();
    al("sil-hayir").focus();
  }

  // Adresin sonundaki #konu, #materyal veya #sil hangi bölümün açık olduğunu belirler.
  function bolumGoster() {
    var girildi = kullanici !== null;
    var yonetici = girildi && kullanici.login === YONETICI;
    var ekleyebilir = girildi || SUNUCU !== "";
    // Üçüncü sekme yöneticide "Sil", giriş yapmamış kişide giriş formudur.
    var silSekmesi = yonetici || !girildi;
    var bolum = location.hash === "#konu" ? "#konu" : location.hash === "#sil" && silSekmesi ? "#sil" : "#materyal";
    al("giris").hidden = girildi || (ekleyebilir && bolum !== "#sil");
    al("yonetim").hidden = !ekleyebilir;
    al("cikis").hidden = !girildi;
    al("hesap").textContent = girildi ? kullanici.login + " olarak giriş yapıldı." : "Eklemek için giriş yapman gerekmez. Eklediklerin hemen yayınlanır.";
    al("sinir").textContent = sinirMB();
    al("konu-formu").hidden = !ekleyebilir || bolum !== "#konu";
    al("materyal-formu").hidden = !ekleyebilir || bolum !== "#materyal";
    al("silme").hidden = !yonetici || bolum !== "#sil";
    al("sil-sekmesi").hidden = !silSekmesi;
    al("sil-sekmesi").textContent = yonetici ? "Sil" : "Yönetici";
    if (yonetici && bolum === "#sil") silmeListesiniGoster();
    document.querySelectorAll(".bolumler a").forEach(function (a) {
      if (a.hash === bolum) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function turDegisti() {
    var link = document.querySelector("[name=tur]:checked").value === "link";
    al("dosya-alani").hidden = link;
    al("dosya").disabled = link;
    al("link-alani").hidden = !link;
    al("link").disabled = !link;
  }

  function anahtariSil() {
    anahtar = "";
    kullanici = null;
    sessionStorage.removeItem(SAKLAMA);
    localStorage.removeItem(SAKLAMA);
    al("anahtar").value = "";
    konulariGoster();
    bolumGoster();
  }

  function girisYap(deger, hatirla) {
    anahtar = deger;
    durum("Giriş yapılıyor…");
    return Promise.all([istek("https://api.github.com/user"), istek(DEPO), sonHal()]).then(function (s) {
      if (!s[1].permissions || !s[1].permissions.push) {
        throw Hata("Bu hesabın site deposuna yazma izni yok.", 403);
      }
      kullanici = s[0];
      veri = s[2];
      (hatirla ? localStorage : sessionStorage).setItem(SAKLAMA, deger);
      al("anahtar").value = "";
      konulariGoster();
      bolumGoster();
      durum("");
    }).catch(function (h) {
      // İnternet kesintisinde kayıtlı anahtar silinmez.
      if (h.kod === 401 || h.kod === 403 || h.kod === 404) anahtariSil();
      bolumGoster();
      durum(h.message, "hata");
      if (SUNUCU && !kullanici && !veri.konular.length) siteVerisi();
    });
  }

  function sinirMB() { return kullanici ? EN_BUYUK_MB : MISAFIR_EN_BUYUK_MB; }

  function denetle(kayit, dosya) {
    if (!kayit.baslik) return "Başlık boş olamaz.";
    if (dosya) {
      if (UZANTILAR.indexOf(uzanti(dosya.name)) === -1) {
        return "Yalnızca PDF ve resim yüklenebilir. Word veya PowerPoint dosyasını önce PDF olarak kaydet.";
      }
      if (dosya.size > sinirMB() * 1024 * 1024) return "Dosya " + sinirMB() + " MB'tan büyük. Google Drive'a yükleyip linkini ekleyebilirsin.";
      if (!dosya.size) return "Dosya boş.";
      return "";
    }
    var adres;
    try { adres = new URL(kayit.link); } catch (e) { return "Link geçersiz."; }
    if (adres.protocol !== "https:") return "Link https:// ile başlamalı.";
    if (adres.hostname === "classroom.google.com") return "Google Classroom linki eklenemez. Dosyanın kendi linkini kullan veya dosyayı yükle.";
    return "";
  }

  al("giris").addEventListener("submit", function (e) {
    e.preventDefault();
    var dugme = e.target.querySelector("button");
    dugme.disabled = true;
    girisYap(al("anahtar").value.trim(), al("hatirla").checked).then(function () { dugme.disabled = false; });
  });

  al("cikis").addEventListener("click", function () {
    anahtariSil();
    durum("Çıkış yapıldı. Anahtar bu tarayıcıdan silindi.");
  });

  al("sil-hayir").addEventListener("click", function () { al("sil-onay").close(); });
  al("sil-evet").addEventListener("click", function () {
    var secilen = onaylanan;
    al("sil-onay").close();
    calistir(al("silme"), "Siliniyor, sayfayı kapatma…", secilen.sil, function () {
      konulariGoster();
      silmeListesiniGoster();
      durum("\"" + secilen.ad + "\" silindi. Bir iki dakika içinde siteden kalkar.", "tamam");
    }, "Silinemedi. ");
  });

  al("ders").addEventListener("change", konulariGoster);
  al("sinif").addEventListener("change", konulariGoster);
  al("seviye").addEventListener("change", konulariGoster);
  window.addEventListener("hashchange", function () {
    bolumGoster();
    durum("");
  });
  document.querySelectorAll("[name=tur]").forEach(function (r) { r.addEventListener("change", turDegisti); });

  // Kayıt sürerken düğmeleri kapatır, bitince sonucu yazar.
  function calistir(alan, bekleme, is, bitince, hataBasi) {
    var dugmeler = Array.from(alan.querySelectorAll("button")).concat(al("cikis"));
    dugmeler.forEach(function (d) { d.disabled = true; });
    durum(bekleme);
    is().then(bitince).catch(function (h) {
      durum((hataBasi || "Eklenemedi. ") + h.message, "hata");
    }).then(function () {
      dugmeler.forEach(function (d) { d.disabled = false; });
    });
  }

  function eklendi(ad, kayit) {
    var a = document.createElement("a");
    a.href = kayit.ders + ".html?" + new URLSearchParams({ sinif: kayit.sinif, seviye: kayit.seviye, konu: kayit.konu });
    a.textContent = "Ders sayfasında gör";
    durum("\"" + ad + "\" eklendi. Bir iki dakika içinde sitede görünür. ", "tamam").append(a, ".");
  }

  al("konu-formu").addEventListener("submit", function (e) {
    e.preventDefault();
    var konu = {
      ders: al("k-ders").value,
      sinif: Number(al("k-sinif").value),
      seviye: al("k-seviye").value,
      konu: al("k-konu").value.trim()
    };
    if (!konu.konu) return void durum("Konunun adı boş olamaz.", "hata");
    calistir(e.target, "Konu ekleniyor, sayfayı kapatma…", function () { return kullanici ? konuKaydet(konu) : misafirKonuKaydet(konu); }, function () {
      al("k-konu").value = "";
      // Materyal formu yeni konu seçili olarak hazır bekler.
      al("ders").value = konu.ders;
      al("sinif").value = String(konu.sinif);
      al("seviye").value = konu.seviye;
      konulariGoster();
      al("konu").value = konu.konu;
      eklendi(konu.konu, konu);
    });
  });

  al("materyal-formu").addEventListener("submit", function (e) {
    e.preventDefault();
    var linkli = !al("link").disabled;
    var kayit = {
      ders: al("ders").value,
      sinif: Number(al("sinif").value),
      seviye: al("seviye").value,
      konu: al("konu").value,
      baslik: al("baslik").value.trim(),
      link: linkli ? al("link").value.trim() : ""
    };
    var dosya = linkli ? null : al("dosya").files[0];
    var sorun = denetle(kayit, dosya);
    if (sorun) return void durum(sorun, "hata");
    var bekleme = dosya ? "Dosya yükleniyor, sayfayı kapatma…" : "Materyal ekleniyor, sayfayı kapatma…";
    calistir(e.target, bekleme, function () {
      return kullanici ? materyalKaydet(kayit, dosya, al("ornek-sil").checked) : misafirMateryalKaydet(kayit, dosya);
    }, function () {
      ["baslik", "dosya", "link"].forEach(function (id) { al(id).value = ""; });
      al("onay").checked = false;
      konulariGoster();
      eklendi(kayit.baslik, kayit);
    });
  });

  turDegisti();
  var kayitli = localStorage.getItem(SAKLAMA) || sessionStorage.getItem(SAKLAMA);
  if (kayitli) girisYap(kayitli, localStorage.getItem(SAKLAMA) !== null);
  else {
    bolumGoster();
    if (SUNUCU) siteVerisi();
  }
})();
