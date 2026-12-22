// Materyal ekleme sayfası (ekle.html).
// Site sabit dosyalardan oluştuğu için kayıtlar, girilen GitHub anahtarıyla doğrudan depoya yazılır.
// Dosya ve data/materyaller.json aynı commit içinde değişir, böylece yarım kalmış kayıt oluşmaz.
(function () {
  "use strict";

  var DEPO = "https://api.github.com/repos/gib-yardimi/gib-yardimi.github.io";
  var DAL = "main";
  var LISTE = "data/materyaller.json";
  var ORNEK_DOSYA = "dosyalar/ornek.pdf";
  var EN_BUYUK = 25 * 1024 * 1024;
  // SVG bilerek yok: içinde kod çalışabilir ve bu sayfadaki anahtara ulaşabilir.
  var UZANTILAR = ["pdf", "png", "jpg", "jpeg", "gif", "webp"];
  var SAKLAMA = "gib-materyal-anahtari";

  function al(id) { return document.getElementById(id); }

  var anahtar = "";
  var kullanici = null;
  var kayitlar = [];

  function durum(yazi, tur) {
    var kutu = al("durum");
    kutu.hidden = !yazi;
    kutu.className = tur || "";
    kutu.textContent = yazi || "";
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

  // Dalın son halini ve o haldeki materyal listesini getirir.
  function sonHal() {
    return istek(DEPO + "/git/ref/heads/" + DAL).then(function (ref) {
      var sha = ref.object.sha;
      return Promise.all([
        istek(DEPO + "/git/commits/" + sha),
        istek(DEPO + "/contents/" + LISTE + "?ref=" + sha, { accept: "application/vnd.github.raw+json" })
      ]).then(function (s) {
        if (!Array.isArray(s[1])) throw Hata(LISTE + " dosyası okunamadı.");
        return { commit: sha, agac: s[0].tree.sha, liste: s[1] };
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
    return [kayit.ders, kayit.sinif, kayit.baslik].join("-").toLowerCase()
      .replace(/ß/g, "ss").replace(/ı/g, "i")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  function bosYol(ad, uz, dolu) {
    var yol = "dosyalar/" + ad + "." + uz;
    for (var i = 2; dolu.indexOf(yol) !== -1; i++) yol = "dosyalar/" + ad + "-" + i + "." + uz;
    return yol;
  }

  // "atombau" yazılırsa var olan "Atombau" kullanılır, yoksa iki ayrı başlık oluşur.
  function konuDuzelt(kayit, liste) {
    var ayni = liste.find(function (k) {
      return k.ders === kayit.ders && String(k.konu).trim().toLowerCase() === kayit.konu.toLowerCase();
    });
    return ayni ? String(ayni.konu).trim() : kayit.konu;
  }

  function kaydet(kayit, dosya, ornekleriSil) {
    var blob = dosya
      ? base64(dosya).then(function (icerik) {
          return istek(DEPO + "/git/blobs", { method: "POST", body: { content: icerik, encoding: "base64" } });
        })
      : Promise.resolve(null);

    return blob.then(function (b) {
      function dene(kalan) {
        return sonHal().then(function (hal) {
          return istek(DEPO + "/git/trees/" + hal.agac + "?recursive=1").then(function (agac) {
            var dolu = agac.tree.map(function (d) { return d.path; });
            var degisen = [];
            var yeni = {
              ders: kayit.ders,
              sinif: kayit.sinif,
              konu: konuDuzelt(kayit, hal.liste),
              baslik: kayit.baslik,
              link: kayit.link
            };
            if (b) {
              yeni.link = bosYol(dosyaAdi(kayit), uzanti(dosya.name), dolu);
              degisen.push({ path: yeni.link, mode: "100644", type: "blob", sha: b.sha });
            }
            var liste = hal.liste.filter(function (k) { return !(ornekleriSil && k.ornek === true); }).concat(yeni);
            degisen.push({ path: LISTE, mode: "100644", type: "blob", content: JSON.stringify(liste, null, 2) + "\n" });
            var ornekKullaniliyor = liste.some(function (k) { return k.link === ORNEK_DOSYA; });
            if (ornekleriSil && !ornekKullaniliyor && dolu.indexOf(ORNEK_DOSYA) !== -1) {
              degisen.push({ path: ORNEK_DOSYA, mode: "100644", type: "blob", sha: null });
            }
            return istek(DEPO + "/git/trees", { method: "POST", body: { base_tree: hal.agac, tree: degisen } })
              .then(function (t) {
                return istek(DEPO + "/git/commits", {
                  method: "POST",
                  body: {
                    message: "Materyal ekle: " + kayit.baslik,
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
              .then(function () {
                kayitlar = liste;
                return yeni;
              });
          });
        }).catch(function (h) {
          // Bu sırada depoya başka bir değişiklik geldiyse son hal üzerinden yeniden denenir.
          if ((h.kod === 409 || h.kod === 422) && kalan > 0) return dene(kalan - 1);
          throw h;
        });
      }
      return dene(2);
    });
  }

  function konulariGoster() {
    var ders = al("ders").value;
    var konular = kayitlar.filter(function (k) { return k.ders === ders; }).map(function (k) { return String(k.konu).trim(); });
    al("konular").replaceChildren.apply(al("konular"), Array.from(new Set(konular)).sort().map(function (k) {
      var o = document.createElement("option");
      o.value = k;
      return o;
    }));
    al("ornek-alani").hidden = !kayitlar.some(function (k) { return k.ornek === true; });
    if (al("ornek-alani").hidden) al("ornek-sil").checked = false;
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
    al("form").hidden = true;
    al("giris").hidden = false;
  }

  function girisYap(deger, hatirla) {
    anahtar = deger;
    durum("Giriş yapılıyor…");
    return Promise.all([istek("https://api.github.com/user"), istek(DEPO), sonHal()]).then(function (s) {
      if (!s[1].permissions || !s[1].permissions.push) {
        throw Hata("Bu hesabın site deposuna yazma izni yok.", 403);
      }
      kullanici = s[0];
      kayitlar = s[2].liste;
      (hatirla ? localStorage : sessionStorage).setItem(SAKLAMA, deger);
      al("anahtar").value = "";
      al("hesap").textContent = kullanici.login + " olarak giriş yapıldı.";
      al("giris").hidden = true;
      al("form").hidden = false;
      konulariGoster();
      durum("");
    }).catch(function (h) {
      // İnternet kesintisinde kayıtlı anahtar silinmez.
      if (h.kod === 401 || h.kod === 403 || h.kod === 404) anahtariSil();
      al("giris").hidden = false;
      durum(h.message, "hata");
    });
  }

  function denetle(kayit, dosya) {
    if (!kayit.konu || !kayit.baslik) return "Konu ve başlık boş olamaz.";
    if (dosya) {
      if (UZANTILAR.indexOf(uzanti(dosya.name)) === -1) {
        return "Yalnızca PDF ve resim yüklenebilir. Word veya PowerPoint dosyasını önce PDF olarak kaydet.";
      }
      if (dosya.size > EN_BUYUK) return "Dosya 25 MB'tan büyük. Google Drive'a yükleyip linkini ekleyebilirsin.";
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

  al("ders").addEventListener("change", konulariGoster);
  document.querySelectorAll("[name=tur]").forEach(function (r) { r.addEventListener("change", turDegisti); });

  al("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var linkli = !al("link").disabled;
    var kayit = {
      ders: al("ders").value,
      sinif: Number(al("sinif").value),
      konu: al("konu").value.trim(),
      baslik: al("baslik").value.trim(),
      link: linkli ? al("link").value.trim() : ""
    };
    var dosya = linkli ? null : al("dosya").files[0];
    var sorun = denetle(kayit, dosya);
    if (sorun) return void durum(sorun, "hata");

    al("gonder").disabled = true;
    al("cikis").disabled = true;
    durum(dosya ? "Dosya yükleniyor, sayfayı kapatma…" : "Ekleniyor, sayfayı kapatma…");
    kaydet(kayit, dosya, al("ornek-sil").checked).then(function (yeni) {
      ["baslik", "dosya", "link"].forEach(function (id) { al(id).value = ""; });
      al("onay").checked = false;
      konulariGoster();
      var kutu = durum("\"" + yeni.baslik + "\" eklendi. Bir iki dakika içinde sitede görünür: ", "tamam");
      var a = document.createElement("a");
      a.href = yeni.ders + ".html?" + new URLSearchParams({ sinif: yeni.sinif, konu: yeni.konu });
      a.textContent = "listede gör";
      kutu.append(a, ".");
    }).catch(function (h) {
      durum("Eklenemedi. " + h.message, "hata");
    }).then(function () {
      al("gonder").disabled = false;
      al("cikis").disabled = false;
    });
  });

  turDegisti();
  var kayitli = localStorage.getItem(SAKLAMA) || sessionStorage.getItem(SAKLAMA);
  if (kayitli) girisYap(kayitli, localStorage.getItem(SAKLAMA) !== null);
  else al("giris").hidden = false;
})();
