# AltSatır tasarım dili

**Fikir:** Bir sahne aç, cümleleri keşfet, kaydettiklerini tekrar et. Uygulama puan veya seri uydurmaz; yalnızca yerel çalışmadan gelen ilerlemeyi gösterir.

**Dünya:** Güneş sarısı bir açılış paneli, koyu mürekkep çizgileri ve özgün konuşma balonu Satır. Büyük karakter başlangıçta karşılar; çalışma içinde ilk kelime ipucunda ve son cümle gibi gerçek kilometre taşlarında görünür. Boş, düşünme, başarı ve hata ifadeleri aynı karakterin parçalarıdır.

**Renk:** Açık temada güneş sarısı `#f4c84c`, mürekkep `#20334a`, sıcak kâğıt `#f7f3e9` ve petrol `#205e73`; çeviri için açık mavi, kalıplar için kehribar kullanılır. Sepya ve koyu temalar aynı CSS değişkenleriyle kendi yüzey, metin ve eylem renklerini kullanır. Durumlar yalnızca renkle anlatılmaz.

**Tipografi:** Başlıklarda yerel Balsamiq Sans Bold, gövdede sistem yazı tipleri; lisans `web/fonts/OFL.txt`. Başlıklar dengeli satırlanır; cümle büyüklüğü ve satır aralığı ayarlanabilir.

**Bileşenler:** Kalın kontur, sert ofset gölge ve balon kuyruğu başlangıç paneli ve seçili repliği birbirine bağlar. Çeviri ayrı bir balon, ilk kalıp çıkartma gibi gösterilir; diğerleri cümle listesindedir. Sarı başlıklar ve mürekkepli kartlar aynı dili kelime listesi ve tekrara taşır. Hazırlık, kelime listesi, arama ve ayarlar araç menüsündedir; cümle listesi isteğe göre açılır. Gerçek gezilen cümlelere dayalı çubuk ile tekrar eylemi üstte, dinle ve sonraki eylemleri alttadır.

**Yerleşim ve hareket:** Mobilde tek sütun ve alt gezinme; masaüstünde sınırlı okuma genişliği. Satır içi kelimelerin yanı sıra arama araçlarındaki büyük kelime gezinme düğmeleri ve ok tuşları vardır. Tamamlanan tekrar turunda kısa karakter hareketi, düğmelerde basılma hissi kullanılır; `prefers-reduced-motion` animasyonu kapatır. Ses kullanıcı eylemi veya kullanıcının açtığı oto-oku ile başlar.
