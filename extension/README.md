# AltSatır Tarayıcı Eklentisi (Chrome / Edge — Manifest V3)

YouTube ve HTML5 video oynatıcılarındaki İngilizce (ve varsa Türkçe) altyazıları tek tıkla doğrudan [AltSatır](https://altsatir.vercel.app) çalışma ekranına aktaran, sıfır sunuculu hafif tarayıcı köprüsü.

## Kurulum (Chrome ve Edge)

1. Chrome'da `chrome://extensions` (Edge'de `edge://extensions`) adresini aç.
2. Sağ üstteki **Geliştirici modu (Developer mode)** anahtarını aç.
3. **Paketlenmemiş öğe yükle (Load unpacked)** düğmesine tıkla.
4. Bu projedeki `extension` klasörünü seç.

Kurulumdan sonra araç çubuğundan **AltSatır Köprüsü** simgesini sabitleyebilirsin.

## Nasıl Kullanılır?

1. Bir YouTube videosu (`watch`, `shorts`, `live`, `embed`) veya gömülü `<track>` altyazılı bir HTML5 video sayfası aç.
2. Araç çubuğundaki **AltSatır Köprüsü** simgesine tıkla (veya **`Alt+Shift+S`** kısayoluna bas).
3. Eklenti otomatik olarak:
   - YouTube altyazısını (İngilizce + varsa Türkçe + resmi embed zaman senkronu için video kimliği) alır; altyazının (CC) ya da **Transkripti göster** panelinin açık olması gerekmez,
   - bu alınamazsa sayfada açık duran transkript panelini,
   - HTML5 `<video>` `textTracks` izlerini veya ekrandaki canlı altyazıyı algılar.
4. İhtiyacına göre seçim yap:
   - **🚀 Tüm Bölümü AltSatır'da Aç:** Tüm zamanlı altyazıyı (ve varsa TR eşleştirmesi ile YouTube embed senkronunu) açık AltSatır sekmesine odaklanarak (veya yeni sekmede) aktarır.
   - **📌 Aktif Kesiti Gönder (±3 satır):** O an izlediğin saniyenin etrafındaki kısa sahneyi odaklanarak çalışmak için gönderir (açık AltSatır sekmesi varsa yeni sekme çoğaltmaz).
   - **🧺 Replik Sepeti'ne Ekle (`+ Sepete ekle` / `Sepeti aç`):** O anki repliği (varsa TR eşleşmesiyle) yerel `chrome.storage.local` sepetine biriktirir; farklı videolardan topladığın replikleri tek tıkla AltSatır'da çalışma listesi olarak açabilirsin.
   - **⚡ Hızlı Sepet Ekleme (`Alt+Shift+C` & YouTube `+ AltSatır`):** Herhangi bir video sayfasında **`Alt+Shift+C`** kısayoluna basarak veya YouTube oynatıcı sağ alt kontrol çubuğundaki **`+ AltSatır`** düğmesine tıklayarak açılır pencereye gerek kalmadan aktif repliği doğrudan Replik Sepetine ekleyebilirsin.
   - **📋 .srt Kopyala / ⬇ .srt İndir:** Altyazıyı çevrimdışı `.srt` dosyası olarak panoya kopyalar veya bilgisayarına indirir.

## Mağaza için ZIP Paketleme

Proje kökünde bağımlılıksız olarak Chrome Web Store / Edge Add-ons paketini oluşturmak için:

```sh
npm run pack:ext
```

Çıktı `dist/altsatir-extension-v<sürüm>.zip` yoluna yazılır; sürüm `manifest.json` dosyasından okunur (`dist/` klasörü `.gitignore` ile hariç tutulur).

## Gizlilik ve Güvenlik

- **Sıfır arka plan sunucusu:** Hiçbir veri üçüncü parti sunuculara gönderilmez; aktarım yalnızca tarayıcı içi `chrome.storage.local` ve aynı-kaynak (`window.location.origin`) `postMessage` doğrulamasıyla yapılır.
- **YouTube altyazısı YouTube'dan istenir:** Eklenti, açık olan videonun altyazısını yine `youtube.com` adresine sorar; bu istekte hesap çerezlerin gönderilmez.
- **Kısıtlı izinler:** Yalnızca `activeTab`, `storage`, `scripting` ve belirli YouTube / AltSatır adresleriyle sınırlıdır (`<all_urls>` istenmez). Arka plan servis çalışanı (`background.js`) yalnızca `Alt+Shift+C` komutunu dinler; YouTube hızlı düğmesi (`quick-button.js`) yalnızca `youtube.com` sayfalarında çalışır ve `innerHTML` kullanmaz.
- **Yerel geliştirme:** Popup içindeki *Hedef AltSatır adresi* alanından `http://127.0.0.1:8765` veya `http://localhost:...` seçilerek yerel sunucuda test edilebilir.
