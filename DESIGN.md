# AltSatır tasarım dili

**Fikir:** Bir sahne aç, cümleleri keşfet, kaydettiklerini tekrar et. Uygulama puan veya seri uydurmaz; yalnızca yerel çalışmadan gelen ilerlemeyi gösterir.

**Dünya:** Kâğıt yüzeyler, mürekkep tonları ve altyazı balonu biçimindeki özgün Satır karakteri. Satır boş, düşünme, başarı ve hata anlarında görünür; okuma satırını süslemez.

**Renk:** Açık temada sıcak kâğıt `#f7f3e9`, koyu mürekkep `#263a40` ve petrol `#205e73`; çevrimdışı Türkçe ve deyimler için kehribar yüzeyler. Sepya ve koyu temalar aynı CSS değişkenleriyle kendi yüzey, metin ve eylem renklerini kullanır. Durumlar yalnızca renkle anlatılmaz.

**Tipografi:** Başlıklarda yerel Balsamiq Sans Bold, gövdede sistem yazı tipleri; lisans `web/fonts/OFL.txt`. Başlıklar dengeli satırlanır; cümle büyüklüğü ve satır aralığı ayarlanabilir.

**Bileşenler:** Aynı kenar, düğme, sekme ve yüzey dili başlangıçta, çalışma satırlarında ve çekmecelerde kullanılır. Birincil düğmede sert alt gölge, ikincil düğmede sade çerçeve vardır. Durum mesajları ilgili işlemin yanında gösterilir. Çalışmada ikincil araçlar açılır, gezinme aşağıda kalır.

**Yerleşim ve hareket:** Mobilde tek sütun ve alt gezinme; masaüstünde sınırlı okuma genişliği. Satır içi kelimelerin yanı sıra büyük kelime gezinme düğmeleri ve ok tuşları vardır. Yalnız tamamlanan tekrar turunda kısa karakter hareketi bulunur; `prefers-reduced-motion` animasyonu kapatır. Ses kullanıcı eylemi veya kullanıcının açtığı oto-oku ile başlar.
