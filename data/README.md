# Materyal ekleme

Bütün materyaller bu klasördeki `materyaller.json` dosyasındadır. Kayıtlar ders sayfalarında sınıfa ve konuya göre kendiliğinden sıralanır. Yeni bir materyal için dosyayı GitHub'da açın, kalem simgesine basın ve listeye bir kayıt ekleyin. Kayıtların arasında virgül olmalı, son kayıttan sonra virgül olmamalıdır.

```json
{
  "ders": "kimya",
  "sinif": 11,
  "konu": "Atombau",
  "baslik": "Materyalin adı",
  "link": "https://..."
}
```

- `ders`: `kimya`, `biyoloji` veya `fizik`.
- `konu`: Aynı konudaki materyallerde aynı şekilde yazılmalıdır, yoksa ayrı başlıklar oluşur.
- `link`: Dosyanın herkese açık linki. Google Classroom linkleri kabul edilmez.
- `"ornek": true` yazan kayıtlar gerçek materyal değildir, gerçek materyaller eklenince silinmelidir.

Site ve bu depo herkese açıktır. Classroom kodu, öğrenci adı veya not içeren hiçbir şey eklemeyin; yalnızca paylaşma izniniz olan materyalleri ekleyin.
