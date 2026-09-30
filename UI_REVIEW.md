# UI kontrolü — 30 Eylül 2026

## Yerelde eklenenler

- Kelime/ifade anlam kutusu seçilen kelimenin yanında açılır; liste sınırlarına sığdırılır, kapatılabilir ve seçimi dinletebilir. Kelime görünür alanın dışına kaydırılırsa kutu gizlenir.
- Çeviriler dosyalar arasında tekrar kullanılır. Kalıcı önbellek 2000 kayıt ve 500.000 JSON karakteriyle sınırlıdır. Kaydı sil işlemi önbelleği de temizler.
- Seslendirme hızı 0,65 / 0,85 / 1 / 1,15 seçilebilir. Durdur düğmesi ve Escape sesi durdurur. Eski sesin bitiş olayı yeni sesin kontrollerini değiştirmez.

## Gerçek tarayıcı kontrolü

Adres: https://pestil.vercel.app/

`tests/ui-sample.srt` dosyasıyla yükleme, başlatma, cümle ilerletme, bank kelimesinin bağlamsal anlamı ve uzun cümle gösterimi kontrol edildi. 390×844 ve 320×740 görünüm boyutları denendi. Dar ekranda yatay taşma ölçülmedi; 320 piksel görünümde belge içerik genişliği ve kullanılabilir ekran genişliği 305 pikseldi. Mobil gezinme çubuğunun alt kenarı ekranın alt kenarıyla aynıydı. Çalışma araçları açılabildi. Kontrol sırasında tarayıcı hata günlüğü boştu.

Bu test sırasında canlı sürümde yeni ses kontrolleri bulunmuyordu ve kelime anlam kutusunun konumu hâlâ `static` idi. Dolayısıyla bu oturumda eklenen özellikler canlı tarayıcıda doğrulanmış sayılmaz. Güncel dosyalar yayınlandıktan sonra kelime kutusunun konumu, kaydırma sırasında görünürlüğü, ses kontrolleri ve sayfa yenilendiğinde önbellek kullanımı yeniden kontrol edilmeli. Sesin gerçekten duyulması bu otomatik kontrolde doğrulanmadı.

## Otomatik kontrol

19 Node testi geçti. Yeni testler, önbelleğin yeniden açılışta ve dosyalar arasında ağ isteğini önlemesini, silme sırasında temizlenmesini ve seslendirme durumlarının birbirine karışmamasını kapsıyor. JavaScript sözdizimi kontrolü geçti.
