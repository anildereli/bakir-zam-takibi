# Bakır zam takibi

Ürün zamlarını LME bakır fiyatıyla euro ve dolar bazında karşılaştıran sayfa.

- Zam eklemek için sayfada tarih, oran ve şifre girilir. Şifre `anahtar.html` sayfasında bir kez kurulur; `veri.json` içindeki anahtar yalnızca bu şifreyle açılır ve yalnızca bu depoda form (issue) açabilir.
- Şifreyi iptal etmek için GitHub ayarlarından ilgili token silinir, `anahtar.html` ile yenisi kurulur.
- Bakır fiyatı ve euro/dolar kuru hafta içi otomatik güncellenir. Kaynak: [Westmetall](https://www.westmetall.com/en/markdaten.php).
- Marka adı `veri.json` içindeki `baslik` alanındadır.
