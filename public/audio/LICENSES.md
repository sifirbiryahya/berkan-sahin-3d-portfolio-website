# Ses lisansları

| Dosya | Parça | Sanatçı | Albüm | Lisans | Durum |
| ----- | ----- | ------- | ----- | ------ | ----- |
| `sirens.mp3` | Sirens | Ludwig Göransson | The Odyssey (Original Motion Picture Soundtrack) | Telifli ticari eser; kullanım izni **doğrulanmadı** | Site sahibinin seçimi. Dosya git'e eklenmez (`.gitignore`); yalnızca yerelde çalar. |

**Yayından önce:** Bu parça telif hakkıyla korunan bir film müziğidir. Herkese açık bir sitede yayımlamak için hak sahibinden lisans gerekir. Lisans alınmazsa telifsiz bir parçayla değiştirilmelidir; örneğin CC0 ya da açıkça web kullanımına izin veren bir lisansla yayımlanmış bir parça.

Değiştirmek için yeni dosyayı aynı adla (`public/audio/sirens.mp3`) koyun ya da yolu `src/config/audio.ts` içindeki `MUSIC.src` ile değiştirin. Ardından bu tabloya kaynağını ve lisansını yazın. Lisansı doğrulanmış bir dosya git'e eklenebilir: o zaman `.gitignore` içindeki satırı kaldırın.

Dosya yoksa site sessiz kalır. Oynatıcı hata vermez, sayfa etkilenmez.
