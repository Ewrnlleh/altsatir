# AltSatır

AltSatır, ana dili Türkçe olan kullanıcıların bir film veya diziyi izlemeden önce İngilizce altyazısına çalışmasını sağlayan bir web uygulamasıdır. İngilizce altyazıyı yükleyerek cümleleri tek listede okuyabilir, otomatik Türkçe çevirilerini görebilir ve seçtiğiniz kelimelerin anlamına bakabilirsiniz.

Uygulama HTML, CSS ve JavaScript ile hazırlanmıştır. Derleme, hesap oluşturma, veritabanı veya uygulamaya ait bir arka uç sunucusu gerektirmez.

## Özellikler

- İngilizce **SRT ve VTT** dosyalarını seçerek veya sürükleyip bırakarak yükleme.
- Zaman bilgileriyle birlikte tüm altyazı satırlarını tek listede görüntüleme.
- Önceki ve sonraki cümleye geçiş; seçili cümlenin Türkçe çevirisini otomatik açma.
- Cümledeki bir kelimeye dokunarak kelimeyi vurgulama ve Türkçe karşılığını görme.
- Altyazıdaki yaygın deyim adaylarını noktalı alt çizgiyle işaretleme; dokununca gözden geçirilmiş Türkçe anlamını çevrimdışı gösterme.
- Tarayıcının seslendirme özelliğiyle cümleleri ve seçilen kelime/ifadeyi dinleme; 0,65×–1,15× hız seçimi ve durdurma.
- Seçilen kelimenin yanında açılan, kapatılabilen anlam kutusu.
- Altyazı metninde arama ve belirli bir dakikaya atlama.
- Açılan cümleleri otomatik sayma, son dosyayı ve kaldığın yeri tarayıcıda saklama.
- Sonraki iki cümlenin çevirisini önceden hazırlama.
- 12 çok anlamlı kelimede cümledeki ipuçlarına göre olası Türkçe anlam gösterme.
- **Sonra bak** ile cümle işaretleme ve yalnızca işaretli cümlelerde gezinme.
- Kelime ve ifadeleri Türkçe anlamı, kullanım cümlesi, dosya adı ve zamanı ile kişisel listeye ekleme; listede arama ve kayıt kaldırma.
- Bölünmüş cümleleri açılıp kapatılabilir biçimde birleştirerek birlikte çevirme.
- Açık, koyu veya sistem teması; yazı boyutu ve satır aralığı ayarları.
- Mobil ekranlara uyumlu arayüz ve klavye kısayolları.
- Büyük listelerde 200 cümlelik parçalar; ileri/geri gezinme diğer parçaya otomatik geçer.
- Çalışma sırasında yükleme alanını kapatan odaklı ekran, sabit gezinme çubuğu ve seçili satırda açılan işlemler.

## Çalıştırma

### Dosyayı doğrudan açma

Projedeki `web/index.html` dosyasını güncel bir tarayıcıyla açın. Temel kullanım için paket kurulumu gerekmez. Çevrimiçi çeviri, internet bağlantısına ve tarayıcının ağ isteklerine izin vermesine bağlıdır.

### Yerel HTTP sunucusu

Projeyi herhangi bir statik dosya sunucusuyla, `web` klasörünü kök dizin olarak kullanarak çalıştırabilirsiniz.

**Python 3 kuruluysa**, proje ana klasöründe şu komutu çalıştırın:

```sh
python -m http.server 8765 --bind 127.0.0.1 --directory web
```

Ardından [yerel uygulamayı açın](http://127.0.0.1:8765/). Sunucuyu durdurmak için terminalde `Ctrl+C` kullanın. Python, yalnızca bu sunucu seçeneği için gereklidir.

## Vercel'de yayınlama

Depoyu Vercel'e bağlarken **Root Directory** olarak proje kökünü (`.`) seçin. Kök dizindeki `vercel.json`, statik yayın klasörünü `web` olarak ayarlar; paket kurulumu veya derleme komutu gerekmez. Yayınlanan sitenin ana adresi `web/index.html` dosyasını, `/styles.css`, `/app.js` ve `/favicon.svg` adresleri ise aynı klasördeki dosyaları sunar.

## Kullanım

1. İngilizce `.srt` veya `.vtt` dosyanızı yükleyin.
2. Dosya yüklenince çalışma otomatik başlar. Önceki kayda **Kaldığın yerden devam et** ile dönülebilir.
3. **İlerle** ve **Önceki** düğmeleriyle cümleler arasında gezinin. Yeni cümle seçildiğinde onun çevirisi açılır.
4. Bir kelimenin üzerine dokunarak Türkçe karşılığını görün. Birkaç kelime için **Diğer → İfade seç** düğmesine, ardından ilk ve son kelimeye dokunun. Seçilen ifade birlikte çevrilir.
   Noktalı alt çizgili bir deyim adayına dokunursanız bütün ifade seçilir ve Türkçe deyim anlamı hemen gösterilir.
5. Bir satırın zamanına dokunarak o cümleye geçin; **Dinle** düğmesiyle cümleyi seslendirin.
6. Arama alanıyla istediğiniz kelime veya cümleyi bulun. **Dakikaya git** alanına `12:30` veya `01:12:30` gibi bir zaman girin.
7. Anlamadığınız cümlede **Diğer → Sonra bak** düğmesine dokunun. **Ara ve ayarlar → İşaretliler** filtresiyle bu cümleleri görüntüleyin. İleri/geri düğmeleri ve yukarı/aşağı okları filtredeki cümleler arasında gezer.
8. Kelime veya ifade anlamı açıldığında **Kaydet** düğmesiyle kaydedin. **Kelime listem** bölümünde kayıtları arayabilir veya kaldırabilirsiniz. Çeviri henüz alınmadıysa ekleme düğmesi bekler.
9. **Bölünmüş cümleleri birleştir** seçeneğini kapatıp orijinal satırlara dönebilirsiniz. **Okuma ayarları** bölümünden tema, yazı boyutu ve satır aralığını değiştirin.

İlerleme, açılan benzersiz cümlelerin sayısını gösterir; öğrenme düzeyini ölçmez. Aynı cümleye tekrar dönmek sayacı artırmaz.

### Klavye kısayolları

| Tuş | İşlev |
| --- | --- |
| `→` | Seçili cümlede sonraki kelimenin Türkçe karşılığını açar. |
| `←` | Seçili cümlede önceki kelimenin Türkçe karşılığını açar. |
| `↓` | Sonraki cümleye geçer ve çevirisini açar. |
| `↑` | Önceki cümleye geçer ve çevirisini açar. |
| `Shift + → / ←` | Seçili kelimeden başlayarak ifadeyi genişletir veya daraltır. |
| `/` | Arama alanına odaklanır. |
| `Boşluk` | Seçili cümle listede görünüyorsa onu seslendirir. |

Metin alanlarında yazarken kısayollar çalışmaz. Bir düğme odaktayken Boşluk tuşu o düğmenin normal davranışını kullanır.

## Çeviri ve veri kullanımı

- Altyazı dosyası tarayıcıda okunur; uygulama dosyanın tamamını bir sunucuya yüklemez.
- Çeviri için önce tarayıcının `Translator` API'si kontrol edilir. İngilizce–Türkçe modeli kullanıma hazırsa yerel model kullanılır.
- Yerel çeviri kullanılamazsa seçilen cümle veya kelime **MyMemory** hizmetine gönderilir. Uzun cümleler daha küçük parçalara ayrılır.
- Son 300 çeviri çalışma kaydıyla birlikte tutulur. Ayrıca dosyalar arasında kullanılabilen önbellek en fazla 2000 çeviriyi ve 500.000 karakterlik JSON verisini tarayıcıda saklar; sınır aşılınca en eski kullanılan kayıtlar çıkarılır. Hazır çeviriler için tekrar ağ isteği yapılmaz. Yeni çeviriler internet gerektirir.
- **Kaydı sil** çalışma kaydıyla birlikte çeviri önbelleğini de temizler. Kelime listesi ve okuma ayarları korunur.
- Son altyazı, kaldığın satır, işaretler, birleştirme tercihi ve görülen satırlar `localStorage` içinde saklanır. Sayfa yenilendiğinde **Kaldığın yerden devam et** düğmesiyle dosyayı tekrar yüklemeden devam edebilirsin. Yeni dosya önceki çalışma kaydının yerini alır. **Kaydı sil** düğmesi çalışma kaydını kaldırır; kişisel kelime listesi ve okuma ayarları ayrı saklanır. Tarayıcı verileri silinirse kayıtlar kaybolur; kayıt engellendiğinde veya depolama alanı dolduğunda uyarı gösterilir.
- Kişisel kelime listesi yeni dosya yüklenince korunur. En fazla 2000 kelime/ifade kaydı tutulur. Aynı ifade aynı cümleyle tekrar eklenmez; farklı kullanım cümleleri ayrı saklanabilir.
- Seçili cümleye ek olarak sonraki iki cümle sırayla çevrilir. Dosya veya konum değişince eski hazırlık turu durur. Daha önce alınmış çeviriler yeniden istenmez.
- Yazı için cihazın sistem yazı tipleri kullanılır.

### Cümle birleştirme

Yeni dosyalarda birleştirme varsayılan olarak açıktır. Bitiş noktalaması olmayan bir satır, sonraki satır küçük harfle devam ediyorsa veya önceki satır bağlantı sözcüğüyle bitiyorsa birleştirilebilir. Aradaki boşluk en fazla iki saniye olmalıdır. Konuşmacı işaretleri, dört satır veya 280 karakter sınırı birleştirmeyi durdurur. Zaman bilgileri ilk ve son parçayı kapsar; orijinal satırlar saklanır. Birleştirme dilbilimsel olarak kusursuz değildir; yanlış birleşmede seçeneği kapatabilirsiniz. İşaretler orijinal satırlara bağlı tutulduğu için görünüm değişince korunur.

### Deyim verisi

`web/idioms.js`, [baiango/english_idioms](https://github.com/baiango/english_idioms) listesinden seçilmiş 91 deyim ve uygulama için eklenmiş 5 yaygın fiil kalıbını içerir. Türkçe karşılıkları uygulama için hazırlanmıştır. Kaynak depo [Unlicense](https://github.com/baiango/english_idioms/blob/main/LICENSE.md) lisansıyla yayımlanmıştır. Kaynak listeyi bütünüyle eklemedik: depo sahibi bazı girdilerin hatalı veya uydurma olabileceğini belirtiyor.

Eşleştirme, sözcük sırasını ve ilk fiilin desteklenen çekimlerini kullanır (`give up / gave up / giving up` gibi). Araya giren sözcükler, bazı çekimler ve farklı deyim varyantları kaçabilir; düz anlamdaki kullanımlar yanlış aday olabilir. Bu nedenle arayüz **deyim adayı** der. Ok tuşlarıyla bu kelimelere geldiğinde deyimin tamamının anlamı açılır.

`web/study-tools.js`, 12 çok anlamlı kelime için cümledeki belirli ipuçlarından olası anlam seçer. Bu, bütün kelimeleri bağlama göre çözümleyen bir dil modeli değildir. Eşleşmeyen kelimelerde genel çeviri ile cümle çevirisi birlikte değerlendirilmelidir.

## Proje yapısı

```text
pestil-app/
├── README.md
├── vercel.json # Vercel statik yayın ayarları
└── web/
    ├── index.html   # Sayfa yapısı ve kontroller
    ├── styles.css   # Görsel tasarım ve mobil yerleşim
    ├── app.js       # Altyazı ayrıştırma, gezinme, çeviri ve kelime seçimi
    ├── idioms.js    # Seçilmiş deyimler ve Türkçe anlamları
    ├── study-tools.js # Kayıt doğrulama ve bağlam ipuçları
    └── favicon.svg  # Sekme simgesi
```

## Geliştirme ve kontrol

Dosyalarda değişiklik yaptıktan sonra tarayıcıyı yenileyin. Paket kurulumu ve derleme gerekmez. Node.js ile işlev testleri çalıştırılabilir: `node --test tests/study-tools.test.cjs`. Testler kayıt geri yükleme, çeviri hazırlığı, dosya değişimindeki yanıtlar, deyim çekimleri, bağlam ipuçları, cümle birleştirme, işaretler, kelime listesi ve okuma ayarlarını kontrol eder; tarayıcıda görsel kontrol yerine geçmez.

Node.js kuruluysa JavaScript sözdizimini kontrol edebilirsiniz:

```sh
node --check web/app.js
```

Arayüz değişikliklerinde örnek bir altyazıyla dosya yükleme, ileri/geri gezinme, otomatik çeviri, kelime seçimi, arama ve dakikaya atlama akışlarını kontrol edin. Sözdizimi kontrolü tarayıcı davranışını doğrulamaz.

## Sınırlar ve sorun giderme

- Dosya sınırları: 2 MB, 6000 satır, satır başına 1000 karakter ve toplam 500000 karakter. Geçersiz dakika/saniye değerleri kabul edilmez.
- Güvenlik incelemesinin bulguları, düzeltmeler ve doğrulama sınırları [SECURITY_REVIEW.md](SECURITY_REVIEW.md) içinde açıklanır. Vercel güvenlik başlıkları yeniden yayınlandıktan sonra uygulanır; yerel dosya açılışında bu HTTP başlıkları kullanılmaz.

- **Çeviri gelmiyorsa:** İnternet bağlantısını kontrol edin ve cümleyi yeniden seçin. Cümle çevirisi başarısız olduğunda Google Çeviri bağlantısı da gösterilir. Kelime çevirisini tekrar denemek için kelimeye yeniden dokunun.
- **Ses çıkmıyorsa:** Seslendirme desteği ve kullanılabilir İngilizce sesler tarayıcıya ve işletim sistemine bağlıdır.
- **Dosya okunmuyorsa:** Dosyanın geçerli SRT/VTT zaman satırları içerdiğini kontrol edin. Yalnızca düz metin içeren dosyalar desteklenmez.
- **Çeviri anlamı:** Otomatik çeviriler hatalı olabilir. Tek kelime çevirisi cümle bağlamını kullanmaz; bağlamdaki anlam için cümle çevirisini de inceleyin.
- Uygulama video oynatmaz ve videoyla otomatik eşzamanlama yapmaz. Dakikaya atlama, yüklenen altyazının zamanlarını kullanır.
- Türkçe altyazı yükleme, metin yapıştırma, altyazı dışa aktarma ve birden fazla dosya için çalışma arşivi mevcut sürümde bulunmaz. Yalnızca son çalışma saklanır.
