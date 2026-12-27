/**
 * Kayıtlı temayı sayfa ilk kez çizilmeden uygular; yoksa öbür betikler inene kadar koyu temada açık renk sayfa görünür.
 * Bu yüzden <head> içinde "defer" olmadan yüklenir. Güvenlik kuralı (CSP) sayfa içine betik yazmaya izin vermediği için ayrı dosyadadır.
 */
function applyTheme(theme) {
  const pageColors = { light: '#f2f6f1', sepia: '#efe5d0', dark: '#0b1a14' };
  const prefersDark = theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const shown = prefersDark ? 'dark' : pageColors[theme] ? theme : 'light';
  document.documentElement.dataset.theme = shown;
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content', pageColors[shown]);
  return shown;
}

try {
  applyTheme(JSON.parse(localStorage.getItem('altsatir-reading-v1'))?.theme);
} catch { /* Ayar okunamıyorsa sayfa açık temayla açılır. */ }
