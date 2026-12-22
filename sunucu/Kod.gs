// Giriş yapmadan konu ve materyal eklemeyi sağlayan Google Apps Script kodu.
// Kurulum: sunucu/README.md. GitHub anahtarı bu dosyaya YAZILMAZ, "Komut dosyası özellikleri"ne girilir.

var DEPO = "https://api.github.com/repos/gib-yardimi/gib-yardimi.github.io";
var SITE = "https://gib-yardimi.github.io/";
var DAL = "main";
var LISTE = "data/materyaller.json";
var KONULAR = "data/konular.json";
var YAZAR = { name: "gib-yardimi", email: "372449573+gib-yardimi@users.noreply.github.com" };
var DERSLER = ["kimya", "biyoloji", "fizik", "matematik"];
var SINIFLAR = [11, 12];
var SEVIYELER = ["SL", "HL"];
var UZANTILAR = ["pdf", "png", "jpg", "jpeg", "gif", "webp"];
var EN_BUYUK = 15 * 1024 * 1024;
var GUNLUK_SINIR = 60; // Bir günde girişsiz eklenebilecek en fazla kayıt

function doGet() {
  return cevap({ tamam: true });
}

function doPost(e) {
  var kilit = LockService.getScriptLock();
  try {
    if (!kilit.tryLock(30000)) throw kullaniciHatasi("Şu anda başka bir ekleme sürüyor. Biraz sonra yeniden dene.");
    var istek = JSON.parse(e.postData.contents);
    var kayit = istek.islem === "konu" ? konuEkle(istek) : istek.islem === "materyal" ? materyalEkle(istek) : null;
    if (!kayit) throw kullaniciHatasi("Geçersiz istek.");
    haberVer(kayit);
    return cevap({ kayit: kayit });
  } catch (h) {
    if (!h.kullaniciya) console.error(h);
    return cevap({ hata: h.kullaniciya ? h.message : "Sunucuda bir sorun oluştu. Biraz sonra yeniden dene." });
  } finally {
    kilit.releaseLock();
  }
}

function cevap(veri) {
  return ContentService.createTextOutput(JSON.stringify(veri)).setMimeType(ContentService.MimeType.JSON);
}

function kullaniciHatasi(yazi) {
  var h = new Error(yazi);
  h.kullaniciya = true;
  return h;
}

// ---- Denetim ----

function yazi(deger, ad, enUzun) {
  var y = typeof deger === "string" ? deger.replace(/\s+/g, " ").trim() : "";
  if (!y) throw kullaniciHatasi(ad + " boş olamaz.");
  if (y.length > enUzun) throw kullaniciHatasi(ad + " çok uzun.");
  return y;
}

function yer(istek) {
  if (DERSLER.indexOf(istek.ders) === -1 || SINIFLAR.indexOf(istek.sinif) === -1 || SEVIYELER.indexOf(istek.seviye) === -1) {
    throw kullaniciHatasi("Ders, sınıf ve seviye seçilmelidir.");
  }
  return { ders: istek.ders, sinif: istek.sinif, seviye: istek.seviye };
}

function linkDenetle(link) {
  var y = typeof link === "string" ? link.trim() : "";
  var parca = y.match(/^https:\/\/([a-z0-9.-]+)(:\d+)?([\/?#]\S*)?$/i);
  if (!parca || y.length > 2000) throw kullaniciHatasi("Link https:// ile başlayan geçerli bir adres olmalı.");
  if (parca[1].toLowerCase() === "classroom.google.com") throw kullaniciHatasi("Google Classroom linki eklenemez.");
  return y;
}

// Uzantıya güvenilmez; dosyanın ilk baytları da gerçekten PDF veya resim olmalıdır.
function dosyaDenetle(dosya) {
  var parca = String(dosya.ad || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  var uzanti = parca ? parca[1] : "";
  var icerik = dosya.icerik;
  if (UZANTILAR.indexOf(uzanti) === -1) throw kullaniciHatasi("Yalnızca PDF ve resim yüklenebilir.");
  if (typeof icerik !== "string" || icerik.length < 16) throw kullaniciHatasi("Dosya boş.");
  if (icerik.length * 3 / 4 > EN_BUYUK + 2) throw kullaniciHatasi("Dosya 15 MB'tan büyük.");
  var bas = Utilities.base64Decode(icerik.slice(0, 16)).map(function (b) { return String.fromCharCode(b & 255); }).join("");
  var tur = bas.indexOf("%PDF-") === 0 ? "pdf"
    : bas.indexOf("\x89PNG") === 0 ? "png"
    : bas.indexOf("\xff\xd8\xff") === 0 ? "jpg"
    : bas.indexOf("GIF8") === 0 ? "gif"
    : bas.indexOf("RIFF") === 0 && bas.slice(8, 12) === "WEBP" ? "webp" : "";
  if (tur !== (uzanti === "jpeg" ? "jpg" : uzanti)) throw kullaniciHatasi("Dosyanın içeriği uzantısıyla uyuşmuyor veya dosya bozuk.");
  return { uzanti: uzanti, icerik: icerik };
}

function sinirDenetle() {
  var ozellikler = PropertiesService.getScriptProperties();
  var gun = Utilities.formatDate(new Date(), "Europe/Istanbul", "yyyy-MM-dd");
  var kayit = (ozellikler.getProperty("SAYAC") || "").split(" ");
  var adet = kayit[0] === gun ? Number(kayit[1]) : 0;
  if (adet >= GUNLUK_SINIR) throw kullaniciHatasi("Bugünlük ekleme sınırına ulaşıldı. Yarın yeniden dene.");
  ozellikler.setProperty("SAYAC", gun + " " + (adet + 1));
}

// ---- GitHub ----

function github(yol, yontem, govde, kabul) {
  var anahtar = PropertiesService.getScriptProperties().getProperty("GITHUB_ANAHTARI");
  if (!anahtar) throw new Error("GITHUB_ANAHTARI özelliği girilmemiş.");
  var secenekler = {
    method: yontem || "get",
    muteHttpExceptions: true,
    headers: {
      Authorization: "Bearer " + anahtar.trim(),
      Accept: kabul || "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }
  };
  if (govde) {
    secenekler.contentType = "application/json";
    secenekler.payload = JSON.stringify(govde);
  }
  var yanit = UrlFetchApp.fetch(DEPO + yol, secenekler);
  var kod = yanit.getResponseCode();
  if (kod >= 300) {
    var h = new Error("GitHub " + kod + ": " + yol + " " + yanit.getContentText().slice(0, 300));
    h.kod = kod;
    throw h;
  }
  return JSON.parse(yanit.getContentText());
}

function sonHal() {
  var sha = github("/git/ref/heads/" + DAL).object.sha;
  var ham = "application/vnd.github.raw+json";
  return {
    commit: sha,
    agac: github("/git/commits/" + sha).tree.sha,
    liste: github("/contents/" + LISTE + "?ref=" + sha, "get", null, ham),
    konular: github("/contents/" + KONULAR + "?ref=" + sha, "get", null, ham)
  };
}

// Değişikliği tek commit olarak yazar. Arada başka bir değişiklik geldiyse son hal üzerinden yeniden dener.
function yaz(mesaj, hazirla) {
  for (var kalan = 2; ; kalan--) {
    try {
      var hal = sonHal();
      var agac = github("/git/trees", "post", { base_tree: hal.agac, tree: hazirla(hal) });
      var commit = github("/git/commits", "post", { message: mesaj, tree: agac.sha, parents: [hal.commit], author: YAZAR });
      github("/git/refs/heads/" + DAL, "patch", { sha: commit.sha, force: false });
      return;
    } catch (h) {
      if ((h.kod !== 409 && h.kod !== 422) || kalan === 0) throw h;
    }
  }
}

function json(liste) {
  return JSON.stringify(liste, null, 2) + "\n";
}

function konuBul(hal, yeri, ad) {
  var bulunan = hal.konular.concat(hal.liste).filter(function (k) {
    return k.ders === yeri.ders && Number(k.sinif) === yeri.sinif && (k.seviye || "HL") === yeri.seviye &&
      String(k.konu).trim().toLowerCase() === ad.toLowerCase();
  })[0];
  return bulunan ? String(bulunan.konu).trim() : null;
}

// ---- Ekleme ----

function konuEkle(istek) {
  var konu = yer(istek);
  konu.konu = yazi(istek.konu, "Konunun adı", 80);
  sinirDenetle();
  yaz("Konu ekle (girişsiz): " + konu.konu, function (hal) {
    var ayni = konuBul(hal, konu, konu.konu);
    if (ayni) throw kullaniciHatasi("\"" + ayni + "\" konusu bu sınıf ve seviyede zaten var.");
    return [{ path: KONULAR, mode: "100644", type: "blob", content: json(hal.konular.concat(konu)) }];
  });
  return konu;
}

function materyalEkle(istek) {
  var kayit = yer(istek);
  kayit.konu = yazi(istek.konu, "Konu", 80);
  kayit.baslik = yazi(istek.baslik, "Başlık", 150);
  var dosya = istek.dosya ? dosyaDenetle(istek.dosya) : null;
  if (!dosya) kayit.link = linkDenetle(istek.link);
  sinirDenetle();
  var blob = dosya ? github("/git/blobs", "post", { content: dosya.icerik, encoding: "base64" }) : null;
  yaz("Materyal ekle (girişsiz): " + kayit.baslik, function (hal) {
    var konu = konuBul(hal, kayit, kayit.konu);
    if (!konu) throw kullaniciHatasi("Bu konu artık yok. Sayfayı yenile.");
    kayit.konu = konu;
    var degisen = [];
    if (blob) {
      var dolu = github("/git/trees/" + hal.agac + "?recursive=1").tree.map(function (d) { return d.path; });
      kayit.link = bosYol(dosyaAdi(kayit), dosya.uzanti, dolu);
      degisen.push({ path: kayit.link, mode: "100644", type: "blob", sha: blob.sha });
    }
    degisen.push({ path: LISTE, mode: "100644", type: "blob", content: json(hal.liste.concat(kayit)) });
    return degisen;
  });
  return kayit;
}

function dosyaAdi(kayit) {
  return [kayit.ders, kayit.sinif, kayit.seviye, kayit.baslik].join("-").toLowerCase()
    .replace(/ß/g, "ss").replace(/ı/g, "i")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

function bosYol(ad, uzanti, dolu) {
  var yol = "dosyalar/" + ad + "." + uzanti;
  for (var i = 2; dolu.indexOf(yol) !== -1; i++) yol = "dosyalar/" + ad + "-" + i + "." + uzanti;
  return yol;
}

// Eklenenler onaysız yayınlandığı için kod sahibine e-posta gider. E-posta gitmezse ekleme yine geçerlidir.
function haberVer(kayit) {
  try {
    var ad = kayit.baslik || kayit.konu;
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Siteye eklendi: " + ad, [
      kayit.baslik ? "Yeni materyal: " + kayit.baslik : "Yeni konu",
      "Yer: " + kayit.ders + ", " + kayit.sinif + ". sınıf " + kayit.seviye + ", " + kayit.konu,
      kayit.link ? "Materyal: " + (/^https:/.test(kayit.link) ? kayit.link : SITE + kayit.link) : "",
      "",
      "Dosya bir iki dakika içinde açılır. Uygun değilse sil: " + SITE + "ekle.html#sil"
    ].join("\n"));
  } catch (h) {
    console.error(h);
  }
}

// Kurulumda bir kez elle çalıştırılır: izinleri ister ve anahtarı dener. Siteyi değiştirmez.
function kurulumuDene() {
  var hal = sonHal();
  github("/git/blobs", "post", { content: "kurulum denemesi", encoding: "utf-8" });
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "GIB Sayısal: kurulum tamam", "Anahtar çalışıyor. Sitede " + hal.liste.length + " materyal var.");
  console.log("Kurulum tamam. Şimdi web uygulaması olarak dağıtabilirsin.");
}
