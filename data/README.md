# Konu ve materyal ekleme

Bütün materyaller bu klasördeki `materyaller.json` dosyasındadır. Kayıtlar ders sayfalarında sınıfa, seviyeye ve konuya göre kendiliğinden sıralanır. En kolay yol sitedeki [Konu ve materyal ekle](https://gib-yardimi.github.io/ekle.html) sayfasıdır; konuları, dosyaları ve kayıtları kendisi ekler. Elle eklemek için dosyayı GitHub'da açın, kalem simgesine basın ve listeye bir kayıt ekleyin. Kayıtların arasında virgül olmalı, son kayıttan sonra virgül olmamalıdır.

```json
{
  "ders": "kimya",
  "sinif": 11,
  "seviye": "HL",
  "konu": "Atombau",
  "baslik": "Materyalin adı",
  "link": "https://..."
}
```

- `ders`: `kimya`, `biyoloji`, `fizik` veya `matematik`.
- `seviye`: `SL` veya `HL`. Yazılmazsa HL sayılır.
- `konu`: Aynı konudaki materyallerde aynı şekilde yazılmalıdır, yoksa ayrı başlıklar oluşur.
- `link`: Dosyanın herkese açık linki veya bu depodaki yolu, örneğin `dosyalar/atombau.pdf`. Google Classroom linkleri kabul edilmez.
- `"ornek": true` yazan kayıtlar gerçek materyal değildir, gerçek materyaller eklenince silinmelidir.

Yeni konular `konular.json` dosyasında `ders`, `sinif`, `seviye` ve `konu` alanlarıyla tutulur. Materyali olmayan konular da ders sayfasında görünür.

Ekleme için giriş gerekmez, eklenenler hemen yayınlanır (kurulumu: `sunucu/README.md`). Yönetici, aynı sayfanın "Sil" bölümünden konu ve materyal silebilir. Bir konu silinince içindeki materyaller ve dosyaları da silinir.

## Site içinde açılan dosyalar

Şu linkler siteden ayrılmadan açılır, diğer linkler yeni sekmede açılır:

- `dosyalar/` klasörüne yüklenen PDF ve resimler (PNG, JPG, GIF, WebP, SVG). En güvenilir yol budur.
- Google Drive dosya ve klasörleri, Google Dokümanlar, Slaytlar ve E-Tablolar. Paylaşım ayarı "Bağlantıya sahip olan herkes" olmalıdır.
- Başka sitelerdeki PDF ve resimler. Bazı siteler buna izin vermez, o zaman "yeni sekmede aç" linki kullanılır.

Word ve PowerPoint dosyalarını PDF olarak kaydedin veya Google Drive'a yükleyip linkini ekleyin.

`dosyalar/ornek.pdf` yalnızca denemedir, örnek kayıtlarla birlikte silinebilir.

Site ve bu depo herkese açıktır. Classroom kodu, öğrenci adı veya not içeren hiçbir şey eklemeyin; yalnızca paylaşma izniniz olan materyalleri ekleyin.
