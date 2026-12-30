# Desain API SSR dan Hydration Jetz

Status: **tahap 1–3 sudah diimplementasi**, tahap 4 masih usulan. Bagian "Yang berlaku" di bawah mengalahkan usulan di bagian 5–7. Acuan: Jetz 1.4.0 (`packages/jetz/src`).

## 1. Tujuan dan batasan

- Komponen yang sama berjalan di server dan client, tanpa JSX atau langkah kompilasi.
- Aplikasi SPA yang tidak memakai SSR tidak berubah perilakunya.
- v1 merender secara **sinkron**. Data diambil sebelum render.
- Di luar v1: streaming, komponen async, partial/island hydration, replay event sebelum hydration.

## 2. Pembagian paket

| Modul | Isi |
|---|---|
| `@daevsoft/jetz/server` | `renderToString`, `serialize` |
| `@daevsoft/jetz` | `hydrate`, `isServer`, `clientOnly` |
| `@daevsoft/jetz/router` | `router.resolve(url)` |
| `jetz-start` (paket baru, didesain terpisah) | server Node, `load()` per route, build, template HTML |

## 3. Temuan pada perilaku sekarang

Diuji dengan jsdom di Node: komponen di-`Jetz.mount` ke container lepas (tidak menempel ke document).

| Temuan | Dampak ke desain |
|---|---|
| `_if`, `ifElse`, `loop` menghasilkan DOM final | pipeline render yang ada bisa dipakai di server |
| `bind` checkbox hanya mengisi properti `.checked`; `textarea` dan `select` hanya mendapat atribut `value` | perlu serialisasi properti form |
| `onMount` tidak jalan, `effect` jalan, `onRendered` jalan **dua kali** walau container lepas | hook harus diatur di mode server |
| Teks bersebelahan `'a', state, 'b'` menjadi tiga Text node, di HTML tergabung menjadi `axb` | perlu pemisah |
| State teks kosong tidak meninggalkan jejak di HTML | perlu penanda |
| Elemen `_if` yang `false` hilang dari HTML | perlu placeholder |
| Setelah `Jetz.unmount`, state level modul tidak menyimpan container lagi | pembersihan per request bisa memakai jalur yang ada |

## 4. API server

```js
import { renderToString, serialize } from '@daevsoft/jetz/server';

const { html, head, status, redirect } = renderToString(createApp, {
  url: '/products/12',     // dipakai router
  data: { product },       // diteruskan ke createApp(data)
  router: createRouter,    // factory, instance baru per request
});
```

```ts
renderToString(
  createApp: (data?: any) => JetzElement,
  options?: { url?: string; data?: any; router?: () => Router; onError?: (e: unknown) => void }
): { html: string; head: string; status: number; redirect: string | null }

serialize(data: any): string   // JSON yang aman di dalam <script>, "<" menjadi \u003c
```

Contoh server:

```js
const data = { product: await db.product(id) };
const out = renderToString(createApp, { url: req.url, data, router: createRouter });
res.statusCode = out.status;
res.end(`<!doctype html><html><head>${out.head}</head><body>
<div id="app">${out.html}</div>
<script type="application/json" id="jetz-data">${serialize(data)}</script>
<script type="module" src="/client.js"></script></body></html>`);
```

### Urutan kerja `renderToString`

1. Pasang global DOM sekali per proses (`document`, `Node`, `Text`, `Attr`, `HTMLElement`, dst).
2. Aktifkan mode server dan pasang router untuk request ini.
3. `Jetz.mount` ke container lepas, di dalam satu reactive scope.
4. Serialisasi: HTML, penanda, properti form.
5. `finally`: `Jetz.unmount`, dispose scope, kosongkan `remountByAttr`, daftar lifecycle, dan antrean `onRendered`, pulihkan `$route`.

Karena langkah 2 sampai 5 sinkron, dua request tidak bisa saling menyela, sehingga global Jetz cukup dipasang dan dipulihkan. `AsyncLocalStorage` baru dibutuhkan kalau nanti ada render async.

### Pilihan DOM di server

| Opsi | Kelebihan | Kekurangan |
|---|---|---|
| **A. DOM shim** (usulan v1) | jalur render inti hampir tidak berubah | ada dependency, lebih lambat |
| B. renderer yang bisa diganti | cepat, tanpa global | banyak bagian `jetz.js` memakai `instanceof` dan API DOM langsung |
| C. serializer string sendiri | paling cepat | semantik render ditulis dua kali |

Shim menjadi peer dependency opsional. Yang sudah diuji hanya **jsdom**. `linkedom` lebih ringan, tetapi kecocokannya dengan Jetz belum diuji.

### Yang berlaku di tahap 1

- `renderToString(createApp, { data, onError })` mengembalikan `{ html, head }`. `url`, `router`, `status` dan `redirect` baru ada di tahap 2.
- `head` berisi elemen yang ditambahkan render ke `document.head`, misalnya dari `Jetz.style()`.
- DOM server memakai `jsdom` (peer dependency opsional). Jika `document` sudah ada, itu yang dipakai.
- Nilai input `password` sengaja tidak ditulis ke HTML.
- Penanda `ifElse` dibuang dari hasil.
- Client mengosongkan target (`target.replaceChildren()`) sebelum `Jetz.mount`.
- `isServer` hanya `true` selama render berlangsung. `if (!isServer)` di level modul selalu lolos, jadi periksa di dalam komponen.

## 5. API client

```js
import { Jetz } from '@daevsoft/jetz';

const data = JSON.parse(document.getElementById('jetz-data').textContent);
Jetz.hydrate(() => createApp(data), '#app', {
  onMismatch(info) { console.warn(info); },
});
```

```ts
Jetz.hydrate(app, target, options?: {
  onStart?(): void; onLoad?(): void;
  onMismatch?(info: { expected: string; found: string; path: string }): void;
}): void
```

- Node dari server dipakai ulang; event listener dan subscription state dipasang padanya.
- Jika `target` kosong, perilakunya sama dengan `mount`.
- **Mismatch** (v1): panggil `onMismatch`, kosongkan `target`, lalu render ulang seluruhnya di client. Tidak ada perbaikan per node.
- Input `bind` yang sudah diketik user sebelum hydration: nilai DOM menang dan ditulis ke state.
- `Jetz.mount` tidak berubah.

## 6. Protokol penanda HTML

| Penanda | Arti |
|---|---|
| `<!--\|-->` | batas antara dua teks bersebelahan |
| `<!--t-->` | teks reaktif yang sedang kosong |
| `<!--[-->` … `<!--]-->` | rentang `ifElse`, satu `loop`, atau `html()` |
| `<!--off-->` | tempat elemen `_if` / `_elseif` / `_else` yang tidak aktif |

Saat hydration, `<!--off-->` diganti elemen baru yang dibuat di client, lalu siklus kondisi yang ada menyembunyikannya seperti pada mount biasa. Anchor `beforeNode` / `parentNode` tetap terbentuk dengan cara sekarang.

Key `loop` tidak ditulis ke HTML. Client menghitungnya dari data yang sama.

### Perubahan inti yang dibutuhkan

Semua pembuatan dan penyisipan node lewat satu objek internal:

```js
renderer.element(tag)    // mount: createElement | hydrate: klaim node berikutnya
renderer.text(value)
renderer.marker(kind)
renderer.insert(parent, node)   // hydrate: tidak melakukan apa-apa jika sudah di tempatnya
```

Titik yang terkena: `JetzElement.render` dan `append`, `State.generateMutable`, `IfElse`, `ListState`, `Raw`, `AttrSpecial`.

## 7. Aturan untuk penulis komponen

| Fitur | Server | Client saat hydrate |
|---|---|---|
| `onCreate` | jalan | jalan |
| `onMount` | tidak | jalan |
| `onRendered` | tidak (ditahan) | jalan |
| `onUpdate`, `onDestroy` | tidak | seperti biasa |
| `effect`, `listen` | jalan sekali | jalan |
| `defer` | tidak dijadwalkan | seperti biasa |
| `rememberOf` | nilai default | default dulu, nilai tersimpan diterapkan setelah hydration |
| `sessionOf` | kosong | pola sama dengan `rememberOf` |

```js
import { isServer, clientOnly } from '@daevsoft/jetz';

// di dalam komponen, bukan di level modul
if (!isServer) startAnalytics();
div(clientOnly(() => Chart(data), () => p('Memuat grafik…')));
```

`clientOnly(render, fallback)` merender `fallback` di server dan `render` di browser.

**State harus dibuat di dalam factory.** `const cart = stateOf([])` di level modul dipakai bersama semua request, jadi nilai yang diubah satu request terlihat oleh request lain.

`isServer` adalah penanda yang benar. `typeof window` tidak bisa dipakai karena shim memasang `window`.

## 8. Router

```ts
router.resolve(url: string): {
  component: JetzElement | null;
  params: Record<string, string> | null;
  head: JetzElement[];
  status: 200 | 403 | 404;
  redirect: string | null;
}
```

- Tidak menyentuh `window`, `history`, atau `sessionStorage`.
- `constructor` tidak lagi membaca `document.title` atau `window.navigation`; dipindah ke `install`.
- Route tidak cocok: 404, dengan opsi baru `notFound` untuk komponennya.
- Middleware menolak: 403. Jika middleware memanggil `this.redirect(path)` (API baru): 302.
- Middleware tetap sinkron. Autentikasi dari cookie dibaca server dan dimasukkan lewat `data`.
- `head(params)` yang sudah ada dipakai untuk mengisi `head`.
- Server tidak melihat fragment `#/…`, jadi SSR hanya berlaku untuk routing berbasis pathname.
- `asLink` hanya memasang handler klik. Untuk SEO, tautan perlu `href` asli; usulan: `asLink` mengisinya.

### Yang berlaku di tahap 2

- `router.notFound(component, head)` menentukan komponen 404.
- 403 dan 404 tetap merender shell aplikasi dengan isi route kosong. Hanya redirect yang menghasilkan `html` kosong.
- Redirect middleware juga diikuti oleh router di client, dibatasi 10 kali berturut-turut.
- Elemen head hasil server diberi atribut `data-jetz-head`; router di client menggantinya saat `install`.
- `asLink` pada `<a>` mengisi `href` jika belum ada.
- `renderDocument(template, result)` memasukkan `html` dan `head` ke template HTML.
- `installDom()` dipanggil sebelum meng-import aplikasi yang menyentuh DOM saat modul dimuat.
- Prerender docs: `pnpm build && pnpm prerender`. Perintah `build` tidak berubah, jadi deploy belum ikut melakukan prerender.

### Yang berlaku di tahap 3

- Penanda hanya ditulis dengan `renderToString(app, { hydratable: true })`: `|` (dua teks bersebelahan), `t` (teks kosong) dan `off` (cabang tersembunyi). Penanda rentang `[` `]` tidak diperlukan.
- **Mismatch struktur** tidak merender ulang seluruh aplikasi. Mulai titik beda, node dibuat baru dan sisa node server dibuang. `onCreate` tidak jalan dua kali. `onMismatch` melaporkan titik pertama.
- **Beda teks atau class** bukan mismatch: nilai client menang tanpa laporan. Karena itu `rememberOf` tidak perlu ditunda.
- Atribut selain `class` dan `style` yang hanya ada di server dibiarkan.
- Input, checkbox, textarea dan select yang diubah sebelum hydration dipasang kembali, lalu event `input` dan `change` dikirim.
- HTML yang ditulis ulang oleh parser menimbulkan mismatch: `table` tanpa `tbody`, atau `div` di dalam `p`.
- `onMount` yang mengganti isi elemen (misalnya `hljs.highlightElement`) tetap mengganti node server setelah hydration.

## 9. Tahapan

| Tahap | Hasil | Syarat selesai |
|---|---|---|
| 1 | `renderToString`, `serialize`, mode server | snapshot HTML untuk semua konstruksi; 100 render berturut-turut tanpa pertumbuhan subscriber |
| 2 | `router.resolve`, prerender (SSG) | halaman statis untuk route docs; client memakai `mount` setelah `#app` dikosongkan |
| 3 | `hydrate` | node server identik (`===`) setelah hydrate; fuzz `loop` dan kondisi; test mismatch |
| 4 | `jetz-start` | desain terpisah |

Penanda baru ditambahkan di tahap 3. HTML tahap 1 dan 2 bersih tanpa penanda.

## 10. Keputusan yang masih terbuka

1. Tahap 1 memakai `jsdom`. Apakah `linkedom` (perlu diuji) layak menggantikannya?
2. `rememberOf`: menerima kedipan nilai default, atau menyediakan adaptor cookie supaya server tahu nilainya?
3. `effect` jalan di server (usulan sekarang, agar state turunannya benar) atau dimatikan seperti di framework lain?
4. Perlukah `hydrate` memperbaiki mismatch per subtree, bukan render ulang penuh?
