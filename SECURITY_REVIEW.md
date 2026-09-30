# Hata ve güvenlik incelemesi

İnceleme tarihi: 30 Eylül 2026. Kapsam: yerel HTML/CSS/JavaScript kodu, veri saklama, çeviri istemcisi, testler ve Vercel yapılandırması. Canlı yayın, sunucu ve tarayıcıdaki çalışma bu incelemede doğrulanmadı.

## Düzeltilen bulgular

| Bulgu | Etki | Düzeltme |
| --- | --- | --- |
| Dosya boyutu, satır uzunluğu ve ekrana eklenen düğüm sayısı sınırlandırılmamıştı | Büyük veya özel hazırlanmış altyazılar arayüzü kilitleyebilirdi | 2 MB dosya, 6000 satır, satır başına 1000 karakter, toplam 500000 karakter sınırı; 200 cümlelik ekran parçaları |
| Geçersiz dakika/saniye değerleri kabul ediliyordu | Yanlış zamanlar ve gezinme sonuçları | Zaman aralıkları ve kayıt verileri doğrulanıyor |
| Dosya okunurken kayıt silinebilirdi; okuma sonradan tamamlanıyordu | Silinmiş çalışma yeniden açılabilirdi | Silme işleminde okuma sürümü geçersizleştiriliyor |
| Geç gelen çevirilerin ekran güncelleme çağrıları çalışma değişimini kontrol etmiyordu | Silinmiş veya başka dosyaya geçmiş ekrana erişim hatası | Çalışma sürümü ve metin eşleşmesi kontrolü; silmede ekran ve seçim temizliği |
| Hızlı seçimler çok sayıda paralel istek oluşturabiliyordu | Servis kotası, bellek ve bekleme sorunları | En fazla iki aktif çeviri ve 20 bekleyen istek; çalışma değişince ağ ve kuyruk iptali |
| Çeviri yanıtının türü ve büyüklüğü yeterince doğrulanmıyordu | Bozuk servis verisi veya aşırı büyük yanıt işlenebilirdi | Yanıt akışında 64 KiB sınırı, metin türü ve uzunluk kontrolü |

## Güvenliği güçlendiren değişiklikler

- Çeviri yanıtındaki `innerHTML` kaldırıldı. HTML karakter kodları DOM ayrıştırılmadan çözülüyor; altyazı, çeviri ve kişisel liste içerikleri metin olarak gösteriliyor. Önceki textarea kullanımında çalışır bir XSS saldırısı doğrulanmadı; bu değişiklik gereksiz HTML işleme yolunu kaldırıyor.
- Etiket temizleme ifadeleri iç içe açılış karakterlerinde gereksiz geri izlemeyi önleyecek şekilde daraltıldı. Ham satır uzunluğu işlem öncesinde kontrol ediliyor.
- Kaydedilmiş altyazılar, kelime listesi ve çeviri önbelleği için boyut ve tür kontrolleri eklendi.
- Çeviri isteklerinde çerez ve yönlendiren sayfa bilgisi gönderilmiyor.
- `vercel.json` içine CSP, MIME türü koruması, çerçeveye gömme engeli, Referrer-Policy ve kamera/mikrofon/konum kısıtları eklendi. Bunlar yeniden yayınlandıktan sonra HTTP yanıtlarında uygulanır; `file://` açılışında veya standart Python dosya sunucusunda uygulanmaz. CSS ayarlarının çalışma sırasında değişebilmesi için CSP stil kuralı inline stillere izin veriyor; script kuralı inline script ve eval'e izin vermiyor.

## Doğrulama ve sınırlar

- `node --test tests/study-tools.test.cjs` ile kayıt, dosya silme yarışı, eski çeviri yanıtları, dosya/zaman sınırları, yanıt türü/boyutu ve istek eşzamanlılığı kontrol edildi.
- JavaScript sözdizimi, JSON yapılandırması, HTML kontrol kimlikleri ve diff biçimi kontrol edildi.
- İncelenen uygulama dosyalarında gizli anahtar veya parola bulunmadı. Paket yöneticisi bağımlılığı olmadığı için npm bağımlılık taraması uygulanmadı.
- XSS için kullanılan HTML yerleştirme ve dinamik kod çalıştırma yolları uygulama kodunda bulunmuyor. Bu, canlı tarayıcı saldırı testi veya tüm güvenlik açıklarının yokluğuna ilişkin garanti değildir.
- Tarayıcı aracı yerel `file://` sayfasına erişimi engellediği için görsel/etkileşim testi yapılmadı. Canlı sitedeki HTTP başlıkları ve çeviri hizmeti bu incelemede ağ üzerinden test edilmedi.
- Altyazı, kelime listesi ve ilerleme tarayıcıda düz metin saklanır. Çevrimiçi çeviri seçili metni ve hazırlanan sonraki iki cümleyi MyMemory'ye gönderir; bu mevcut ürün davranışıdır.

Başvuru: [Vercel yapılandırması](https://vercel.com/docs/project-configuration), [MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy).
