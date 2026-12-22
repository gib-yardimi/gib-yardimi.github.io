# Girişsiz ekleme kurulumu

Site sabit dosyalardan oluşur. Ziyaretçilerin giriş yapmadan ekleyebilmesi için GitHub anahtarını gizli tutan küçük bir Google Apps Script gerekir. Ücretsizdir ve bir kez kurulur.

1. [GitHub'da yeni bir anahtar oluştur](https://github.com/settings/personal-access-tokens/new?name=GIB+girissiz+ekleme&description=Google+Apps+Script+icin&target_name=gib-yardimi&expires_in=366&contents=write). **Only select repositories** altında yalnızca `gib-yardimi.github.io` deposunu seç. **Contents: Read and write** yazdığını kontrol et. Anahtarı kopyala.
2. [script.google.com](https://script.google.com/create) adresinde yeni bir proje aç. İçindeki kodu sil, [Kod.gs](Kod.gs) dosyasının tamamını yapıştır ve kaydet.
3. Soldaki dişli simgesinden **Proje ayarları**'nı aç. En altta **Komut dosyası özelliği ekle**'ye bas. Özellik adına `GITHUB_ANAHTARI`, değere anahtarı yaz ve kaydet.
4. Düzenleyiciye dön, üstteki listeden `kurulumuDene` işlevini seç ve **Çalıştır**'a bas. Google izin ister. "Google bu uygulamayı doğrulamadı" uyarısında **Gelişmiş**'e, sonra projeye git bağlantısına bas; uygulama senin kendi kodundur. "Kurulum tamam" e-postası gelmelidir.
5. Sağ üstten **Dağıt > Yeni dağıtım** seç, tür olarak **Web uygulaması**'nı işaretle. **Şu kullanıcı olarak yürüt: Ben** ve **Erişimi olanlar: Herkes** seçip dağıt.
6. Çıkan ve `/exec` ile biten web uygulaması adresini `assets/ekle.js` dosyasındaki `SUNUCU` değerine yaz. Bu adres gizli değildir. Anahtarı ise kimseye gönderme ve hiçbir dosyaya yazma.

Notlar:

- Her eklemede, kodu kuran Google hesabına e-posta gider. Uygun olmayanlar [Sil](https://gib-yardimi.github.io/ekle.html#sil) bölümünden silinir.
- Girişsiz eklemeyi durdurmak için Apps Script'te **Dağıt > Dağıtımları yönet** altından dağıtımı arşivle.
- Günde en fazla 60 kayıt ve kayıt başına 15 MB kabul edilir. Sınırlar `Kod.gs` dosyasının başındadır.
- Anahtarın süresi en fazla bir yıldır. Dolunca yenisini oluşturup 3. adımdaki değeri değiştir.
- `Kod.gs` değişirse yeni kodu yapıştır ve **Dağıtımları yönet > Düzenle > Yeni sürüm** ile dağıt. Adres aynı kalır.
