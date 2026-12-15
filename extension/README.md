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
2. Araç çubuğundaki **AltSatır Köprüsü** simgesine tıkla.
3. Eklenti otomatik olarak:
   - YouTube altyazı izlerini (İngilizce + varsa Türkçe + resmi embed zaman senkronu için video kimliği),
   - Açıksa YouTube **Transkripti göster** panelini,
   - HTML5 `<video>` `textTracks` izlerini veya ekrandaki canlı altyazıyı algılar.
4. İhtiyacına göre seçim yap:
   - **🚀 Tüm Bölümü AltSatır'da Aç:** Tüm zamanlı altyazıyı (ve varsa TR eşleştirmesi ile YouTube embed senkronunu) açık AltSatır sekmesine odaklanarak (veya yeni sekmede) aktarır.
   - **📌 Aktif Kesiti Gönder (±3 satır):** O an izlediğin saniyenin etrafındaki kısa sahneyi odaklanarak çalışmak için gönderir (açık AltSatır sekmesi varsa yeni sekme çoğaltmaz).
   - **📋 .srt Kopyala / ⬇ .srt İndir:** Altyazıyı çevrimdışı `.srt` dosyası olarak panoya kopyalar veya bilgisayarına indirir.

## Gizlilik ve Güvenlik

- **Sıfır arka plan sunucusu:** Hiçbir veri üçüncü parti sunuculara gönderilmez; aktarım yalnızca tarayıcı içi `chrome.storage.local` ve aynı-kaynak (`window.location.origin`) `postMessage` doğrulamasıyla yapılır.
- **Kısıtlı izinler:** Yalnızca `activeTab`, `storage`, `scripting` ve belirli YouTube / AltSatır adresleriyle sınırlıdır (`<all_urls>` istenmez).
- **Yerel geliştirme:** Popup içindeki *Hedef AltSatır adresi* alanından `http://127.0.0.1:8765` veya `http://localhost:...` seçilerek yerel sunucuda test edilebilir.
