# AltSatır tasarım dili

**Fikir:** Bir sahne aç, cümleleri keşfet, kaydettiklerini tekrar et. Uygulama puan uydurmaz; ilerleme yalnızca bu tarayıcıdaki gerçek çalışmadan hesaplanır.

**Dünya:** Her şey bir altyazı çiftidir: üstte beyaz İngilizce satır, altında sarı Türkçe satır. Marka, sekme simgesi, giriş ekranı, çalışma ekranı ve alıştırma kartları hep bu çifti kullanır. Akılda kalması gereken tek öge film karesidir (perde): girişteki Boğaz sahnesi, "Kaldığın çalışma" kartı, çalışma ekranı ve bütün alıştırma kartları aynı koyu yeşil perdedir. Perdenin dışındaki her şey sade kalır.

**Renk:** Her rengin tek bir anlamı vardır.

| Renk | Açık tema | Anlamı |
| --- | --- | --- |
| Çam yeşili | `#0f2f24` perde, `#17573f` ana düğme | Sahne ve ileri götüren eylem |
| Beyaz | `#ffffff` | Perdedeki İngilizce satır |
| Altyazı sarısı | `#ffe04d` perdede, `#ffe98a` şerit | Yalnızca Türkçe |
| Pembe | `#ffb9ca`, çizgisi `#c9446c` | Senin işaretin: seçili kelime, açık olan mod, odak halkası |
| Sayfa | `#f2f6f1`, yazı `#12261d` | Zemin |

Perde dışında Türkçe karşılıklar sarı bir şeridin üstünde koyu yazıyla durur, çünkü sarı yazı açık zeminde okunmaz. Koyu temada şerit kalkar, yazının kendisi sarı olur. Sepya temada alıştırma kartları ve çalışma satırı kâğıt rengine döner; resimler ve video koyu perdede kalır. Bütün renkler `web/styles.css` başındaki değişkenlerdedir; perdenin içine giren parçalar `--frame-*` değerlerine kendiliğinden geçer. Hiçbir durum yalnızca renkle anlatılmaz.

**Tipografi:** Tek aile, Atkinson Hyperlegible Next (400, 600, 700). Benzer harfleri birbirinden ayırmak için çizildiği için dil öğrenirken `I`, `l` ve `1` karışmaz. Dosyalar `web/fonts/` içindedir, lisans `web/fonts/OFL.txt`. Etiketler cümle düzenindedir; tamamı büyük harf, orta nokta, süs oku ve emoji kullanılmaz. Cümle büyüklüğü ve satır aralığı ayarlanabilir.

**Çizimler:** Her hazır sahnenin `web/stills/` içinde düz renkli bir SVG karesi vardır ve sahne nerede geçerse orada görünür. Kullanıcının kendi altyazısında resim yerine boş perde ve iki satır çizilir. Boş liste, düşünme, başarı ve hata durumlarında aynı küçük perdenin `#satir-*` simgeleri kullanılır.

**Bileşenler:** Ana düğme dolu yeşil, diğerleri çerçevelidir; bir bölümde en fazla bir ana düğme olur. Açık olan mod pembe zemin ve pembe çizgi alır. Listeler kutu içinde kutu yerine ince çizgiyle ayrılır. Gölge yalnızca sayfanın üstünde duran parçalarda vardır: kelime kartı, menü, bildirim ve pencere. Hata iletisi neyin olmadığını ve ne yapılacağını söyler. Listeden kelime çıkarma gibi geri alınabilen işlemlerde "Geri al" çıkar.

**Yerleşim:** Girişte solda sahne ve çalışma alanı, sağda günlük tekrar ve seviyeye göre üç sahne durur; 1060 pikselin altında tek sütuna iner. Çalışma ekranı ortada tek bir sütundur. Telefonda dinle ve sonraki düğmeleri alta sabitlenir, kelime kartı alttan açılır, mod düğmeleri yana kaydırılan tek satırdır. Yerleşim 320 piksele kadar taşmadan çalışır; satır içi kelimeler ve bağlantılar dışında dokunma hedefleri en az 24 pikseldir.

**Hareket:** Girişte sarı satır, gerçek bir altyazı gibi beyaz satırdan yarım saniye sonra bir kez belirir. Bunun dışında hareket yalnızca bir eylemin sonucunu gösterir. `prefers-reduced-motion` bütün geçişleri kapatır. Ses, kullanıcı bir düğmeye bastığında ya da Oto-oku açıkken başlar.
