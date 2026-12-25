# Ses lisansları

| Dosya      | Parça                | Sanatçı              | Lisans           | Durum                                                                                       |
| ---------- | -------------------- | -------------------- | ---------------- | ------------------------------------------------------------------------------------------- |
| `song.mp3` | Henüz kaydedilmedi   | Henüz kaydedilmedi   | **Doğrulanmadı** | Site sahibinin seçimi. Dosya git'e eklenmez (`.gitignore`); yalnızca yerelde çalar.          |

**Yayından önce:** Parçanın adı, kaynağı ve web sitesinde kullanıma izin veren lisansı bu tabloya yazılır. Lisansı doğrulanmış dosya git'e eklenebilir: o zaman `.gitignore` içindeki satır kaldırılır.

Değiştirmek için yeni dosyayı aynı adla (`public/audio/song.mp3`) koyun ya da yolu `src/config/audio.ts` içindeki `MUSIC.src` ile değiştirin.

Dosya yoksa site sessiz kalır. Oynatıcı hata vermez, sayfa etkilenmez.
