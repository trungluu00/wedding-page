// Dựng nội dung thiệp từ wedding.config.js.
// Bản gốc dewanakl/undangan viết cứng mọi thứ trong index.html; ở đây mỗi phần trong
// config.sections được dựng bằng util.h() (mọi chuỗi đi qua textContent, không dùng innerHTML).
import { util } from '../../common/util.js';
import {
    eventDate, longDate, shortDate, timeText, weekday, dayNum, monthYear, calendarUrl, vietQrUrl, plainDate, icsFile } from '../../common/format.js';
import { photoAttrs, COLUMN_SIZES } from '../../common/photo.js';

const { h, icon } = util;

const FAMILY_LABEL = { 'nha-trai': 'Nhà trai', 'nha-gai': 'Nhà gái' };

/** "Bác Hùng" — tránh lặp nếu tên đã có sẵn xưng hô ("Bác Hùng" + "Bác"). */
export const guestDisplay = (guest) => {
    if (!guest) {
        return 'Quý vị';
    }
    const name = String(guest.name ?? '').trim();
    const xh = String(guest.xungHo ?? '').trim();
    if (!xh || name.toLowerCase().startsWith(xh.toLowerCase() + ' ') || name.toLowerCase() === xh.toLowerCase()) {
        return name || xh || 'Quý vị';
    }
    return `${xh} ${name}`.trim();
};

/**
 * Sự kiện khách được thấy, xếp theo thời gian: audience có "all", hoặc trùng side/groups của khách.
 * Người mở link không có mã khách (hoặc mã không có trong Sheet) mang nhãn "public".
 * Chỉ tính side/groups có xuất hiện trong audience của sự kiện nào đó: khách chưa điền side, hay side gõ sai
 * (vd "ban-be"), cũng tính là "public" (thấy đủ sự kiện chung) thay vì không thấy sự kiện nào.
 */
export const visibleEvents = (events, guest) => {
    const list = events ?? [];
    const known = new Set(list.flatMap((ev) => (Array.isArray(ev.audience) ? ev.audience : [])));
    const tags = guest ? [guest.side, ...(Array.isArray(guest.groups) ? guest.groups : [])].filter((t) => t && known.has(t)) : [];
    const byTime = (a, b) => (eventDate(a)?.getTime() ?? 0) - (eventDate(b)?.getTime() ?? 0);
    return list.filter((ev) => {
        const aud = Array.isArray(ev.audience) && ev.audience.length ? ev.audience : ['all'];
        if (aud.includes('all')) {
            return true;
        }
        if (!tags.length) {
            return aud.includes('public');
        }
        return aud.some((a) => tags.includes(a));
    }).sort(byTime);
};

/**
 * Khách thấy nhiều "sự kiện chính" ở các nơi khác nhau (link chung, bạn chung, chưa biết nhà): không chọn hộ
 * một nhà cho nút "Lưu vào lịch" / dòng đếm ngược, tránh lưu nhầm địa điểm nhà kia vào lịch của khách.
 */
export const mainIsAmbiguous = (visible) => new Set((visible ?? []).filter((e) => e.main).map((e) => e.venue)).size > 1;

/** Sự kiện chính (cho bìa, đếm ngược): sự kiện "all" sớm nhất, nếu không có thì sự kiện thấy được sớm nhất. */
export const mainEvent = (events, visible) => {
    const byTime = (a, b) => (eventDate(a)?.getTime() ?? 0) - (eventDate(b)?.getTime() ?? 0);
    // Ưu tiên sự kiện đánh dấu main: true (ngày cưới chính) trong số khách được thấy
    const mains = [...visible].filter((e) => e.main).sort(byTime);
    if (mains.length) {
        return mains[0];
    }
    const all = [...visible].filter((e) => (e.audience ?? ['all']).includes('all')).sort(byTime);
    return all[0] ?? [...visible].sort(byTime)[0] ?? (events ?? [])[0] ?? null;
};

const fill = (text, khach) => String(text ?? '').split('{khach}').join(khach);

/** Link theo nhà (?ben=nha-trai / ?ben=nha-gai) → "nha-trai" / "nha-gai"; giá trị khác → "". */
export const sideFromParam = (v) => {
    const s = String(v ?? '').trim().toLowerCase();
    return s === 'nha-trai' || s === 'nha-gai' ? s : '';
};

/** Lời chung, ghi đè bằng lời riêng của nhà đó (texts.bySide[ctx.side]). */
const text = (cfg, ctx, key) => cfg.texts?.bySide?.[ctx?.side]?.[key] ?? cfg.texts?.[key];

export const ornament = (cfg, small = false, large = false) => {
    const type = cfg.theme?.ornament ?? 'song-hy';
    if (type === 'none') {
        return null;
    }
    const cls = `ornament ${small ? 'ornament-sm' : ''} ${large ? 'ornament-lg' : ''}`;
    if (type === 'monogram') {
        const g = (cfg.couple.groom.shortName || cfg.couple.groom.fullName).trim()[0] ?? '';
        const b = (cfg.couple.bride.shortName || cfg.couple.bride.fullName).trim()[0] ?? '';
        return h('div', { class: `${cls} ornament-monogram`, 'aria-hidden': 'true' }, `${g}&${b}`);
    }
    return h('div', { class: `${cls} ornament-song-hy`, 'aria-hidden': 'true' }, '囍');
};

/**
 * Ảnh có srcset (mã ảnh pNN) hoặc src thường. Chạm để xem bản 2560px.
 * @param {string} ref
 * @param {string} alt
 * @param {string} cls
 * @param {{eager?: boolean, priority?: boolean, sizes?: string, zoom?: boolean, group?: string}} [opt]
 *   priority: tải trước mọi thứ (chỉ ảnh bìa thư — thứ khách thấy đầu tiên)
 */
const img = (ref, alt, cls, opt = {}) => {
    if (!ref) {
        return null;
    }
    const zoom = opt.zoom !== false;
    return h('img', {
        ...photoAttrs(ref, opt.sizes ?? COLUMN_SIZES),
        alt: alt || 'Ảnh cưới',
        class: `${cls} ${zoom ? 'js-zoom cursor-pointer' : ''}`.trim(),
        loading: opt.eager ? 'eager' : 'lazy',
        fetchpriority: opt.priority ? 'high' : null,
        decoding: 'async',
        'data-group': opt.group ?? null,
    });
};

/** sizes cho ảnh cố định bề ngang theo rem. */
const fixedSizes = (rem) => `${Math.round(rem * 16)}px`;

const divider = () => h('div', { class: 'divider-ornament', 'aria-hidden': 'true' }, icon('fa-heart', 'fa-xs'));

// Như trang xem thử: mọi phần cùng nền kem, thẻ nền trắng (surface). `alt` giữ lại để tương thích, không đổi nền.
const sectionShell = (id, { kicker, title }, ...children) => h('section', { id, class: 'text-center bg-page' },
    kicker ? h('p', { class: 'section-kicker mb-1' }, kicker) : null,
    title ? h('h2', { class: 'section-title mb-0' }, title) : null,
    title ? divider() : null,
    ...children,
);

/** "Trung & Nhi"; thiệp nhà gái (khách nhà gái / ?ben=nha-gai) ghi tên cô dâu trước: "Nhi & Trung", như thiệp in. */
const coupleNames = (cfg, ctx) => (ctx?.side === 'nha-gai'
    ? `${cfg.couple.bride.shortName} & ${cfg.couple.groom.shortName}`
    : `${cfg.couple.groom.shortName} & ${cfg.couple.bride.shortName}`);

// ---------------------------------------------------------------------------
// Từng phần
// ---------------------------------------------------------------------------

export const renderCover = (cfg, ctx) => {
    const main = ctx.main;
    const d = main ? eventDate(main) : null;
    // Bìa thư theo trang xem thử (preset Lục bảo): nền màu chính, 囍 vàng đồng, nút "Mở thiệp" nền vàng đồng.
    return h('div', { class: 'cover d-flex justify-content-center overflow-y-auto px-3' },
        h('div', { class: 'd-flex flex-column text-center align-items-center py-4 my-auto' },
            cfg.photos?.cover ? ornament(cfg) : ornament(cfg, false, true),
            h('p', { class: 'cover-small mt-3 mb-3' }, 'Thiệp mời cưới'),
            cfg.photos?.cover
                ? img(cfg.photos.cover, `Ảnh ${coupleNames(cfg, ctx)}`, 'cover-photo mb-3', { eager: true, priority: true, zoom: false, sizes: fixedSizes(12) })
                : null,
            h('h1', { class: 'font-esthetic cover-names mb-1' }, coupleNames(cfg, ctx)),
            d ? h('p', { class: 'cover-date mb-3' }, shortDate(d)) : null,
            h('p', { class: 'cover-small mb-1' }, 'Kính mời'),
            h('p', { class: 'cover-guest mb-1', id: 'cover-guest' }, ctx.khach),
            h('p', { class: 'cover-small cover-line mb-4' }, text(cfg, ctx, 'coverLine') || 'tới dự lễ cưới của chúng tôi'),
            h('button', { type: 'button', class: 'btn btn-cover rounded-pill px-4 py-2', id: 'button-open' },
                icon('fa-envelope-open', 'me-2'), 'Mở thiệp'),
        ),
    );
};

const renderHero = (cfg, ctx) => {
    const d = ctx.main ? eventDate(ctx.main) : null;
    return h('section', { id: 'home', class: 'bg-page text-center pt-5' },
        h('p', { class: 'section-kicker mb-2' }, 'Chúng tôi kết hôn'),
        h('h1', { class: 'font-esthetic mb-4', style: { fontSize: '3.25rem', color: 'var(--c-strong)' } }, coupleNames(cfg, ctx)),
        h('div', { class: 'px-4' }, img(cfg.photos?.hero, `Ảnh cưới ${coupleNames(cfg, ctx)}`, 'hero-photo', { eager: true, sizes: '(min-width: 768px) 432px, calc(100vw - 3rem)' })),
        d ? h('p', { class: 'mt-4 mb-1 font-display', style: { fontSize: '1.15rem' } }, longDate(d)) : null,
        ctx.main?.lunar ? h('p', { class: 'text-muted-c small mb-3' }, `(${ctx.main.lunar})`) : null,
        h('div', { class: 'd-flex flex-wrap justify-content-center gap-2' },
            // Thấy sự kiện chính ở cả hai nhà thì không lưu hộ một nhà — mỗi thẻ sự kiện có nút "Lưu lịch" riêng
            ctx.main && !mainIsAmbiguous(ctx.events) ? calendarLink(cfg, ctx, ctx.main, `Đám cưới ${coupleNames(cfg, ctx)}`, 'Lưu vào lịch', 'btn btn-outline-auto btn-sm rounded-pill px-3 shadow-sm') : null,
            h('button', { type: 'button', class: 'btn btn-outline-auto btn-sm rounded-pill px-3 shadow-sm', id: 'button-share' },
                icon('fa-share-nodes', 'me-2'), 'Chia sẻ thiệp')),
        h('div', { class: 'd-flex justify-content-center align-items-center mt-4 mb-1' },
            h('div', { class: 'mouse-animation border border-2 rounded-5 px-2 py-1 opacity-50', style: { borderColor: 'var(--c-muted)' } },
                h('div', { class: 'scroll-animation rounded-4', style: { backgroundColor: 'var(--c-muted)' } }))),
        h('p', { class: 'm-0 text-muted-c', style: { fontSize: '0.8rem' } }, 'Vuốt xuống'),
    );
};

const renderInvitation = (cfg, ctx) => h('section', { id: 'invitation', class: 'bg-page text-center statement' },
    cfg.photos?.statement ? h('img', { ...photoAttrs(cfg.photos.statement), alt: '', class: 'statement-bg', loading: 'lazy', decoding: 'async', 'aria-hidden': 'true' }) : null,
    h('div', { class: 'position-relative' },
        h('div', { class: 'd-flex justify-content-center mb-3' }, ornament(cfg, true)),
        cfg.texts?.quote ? h('p', { class: 'quote px-2 mb-0', 'data-aos': 'fade-up' }, `“${cfg.texts.quote}”`) : null,
        divider(),
        h('p', { class: 'px-2 mb-0', style: { fontSize: '1.05rem' }, 'data-aos': 'fade-up', id: 'invitation-text' }, fill(text(cfg, ctx, 'invitation'), ctx.khach)),
    ),
);

const personCard = (p, role, side, aos) => h('div', { class: 'py-2', 'data-aos': aos },
    img(p.portrait, `${role} ${p.fullName}`, 'portrait mb-3 mx-auto d-block', { sizes: fixedSizes(11) }),
    h('p', { class: 'section-kicker mb-1' }, role),
    h('h3', { class: 'font-esthetic mb-2', style: { fontSize: '2.4rem', color: 'var(--c-strong)' } }, p.displayName || p.fullName),
    (p.father || p.mother) ? h('p', { class: 'mb-1 small' },
        h('span', { class: 'text-muted-c' }, `${FAMILY_LABEL[side]}: `),
        [p.father, p.mother].filter(Boolean).join(' & ')) : null,
    // Địa chỉ không hiện ở đây: tổ chức tại gia nên đã có trong mục Sự kiện
    p.bio ? h('p', { class: 'mb-2 px-3' }, p.bio) : null,
    p.phone ? h('a', { class: 'btn btn-outline-auto btn-sm rounded-pill px-3', href: `tel:${String(p.phone).replace(/[^\d+]/g, '')}` },
        icon('fa-phone', 'me-2'), `Gọi ${role.toLowerCase()}`) : null,
);

const renderCouple = (cfg, ctx) => {
    const groom = personCard(cfg.couple.groom, 'Chú rể', 'nha-trai', 'fade-right');
    const bride = personCard(cfg.couple.bride, 'Cô dâu', 'nha-gai', 'fade-left');
    const amp = h('p', { class: 'font-esthetic my-3', style: { fontSize: '3.5rem', color: 'var(--c-accent)' } }, '&');
    // Thiệp nhà gái: cô dâu và bố mẹ nhà gái đứng trước, như thiệp in
    const pair = ctx?.side === 'nha-gai' ? [bride, amp, groom] : [groom, amp, bride];
    return sectionShell('couple', { kicker: ctx?.side === 'nha-gai' ? 'Cô dâu & chú rể' : 'Chú rể & cô dâu', title: 'Đôi nét về chúng tôi' }, h('div', { class: 'overflow-hidden' }, ...pair));
};

/**
 * Nút lưu lịch: iPhone / iPad / Safari trên Mac tải file .ics (mở thẳng app Lịch),
 * máy khác (và trình duyệt trong Zalo/Messenger, không tải file được) mở Google Calendar.
 */
const calendarLink = (cfg, ctx, ev, title, label, cls) => {
    const details = fill(text(cfg, ctx, 'invitation'), ctx.khach);
    const ua = navigator.userAgent;
    const inApp = /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line\/|Messenger/i.test(ua);
    const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints > 1 || (/Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua))));
    const google = calendarUrl(ev, title, details);
    const onclick = apple && !inApp ? (e) => {
        const ics = icsFile(ev, title, details);
        if (!ics) return;
        e.preventDefault();
        const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
        const a = h('a', { href: url, download: `${ev.id || 'dam-cuoi'}.ics` });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    } : null;
    return h('a', { class: cls, href: google, target: '_blank', rel: 'noopener', onclick }, icon('fa-calendar-plus', 'me-2'), label);
};

const eventCard = (cfg, ev, ctx) => {
    const d = eventDate(ev);
    return h('div', { class: 'card-c p-4 mb-4', 'data-aos': 'fade-up' },
        h('h3', { class: 'section-title mb-3', style: { fontSize: '1.35rem' } }, ev.name),
        d ? h('div', { class: 'd-flex justify-content-center align-items-center gap-3 mb-2' },
            h('div', { class: 'text-end small' }, h('div', null, weekday(d)), h('div', { class: 'text-muted-c' }, ev.time ? timeText(d) : '')),
            h('div', { class: 'event-date-big px-3 border-start border-end border-accent' }, dayNum(d)),
            h('div', { class: 'text-start small' }, h('div', null, monthYear(d)))) : null,
        ev.lunar ? h('p', { class: 'small text-muted-c mb-3' }, `(${ev.lunar})`) : null,
        ev.venue ? h('p', { class: 'fw-semibold mb-1' }, ev.venue) : null,
        ev.address ? h('p', { class: 'small mb-3' }, icon('fa-location-dot', 'me-1 text-accent-c'), ev.address) : null,
        ev.note ? h('p', { class: 'small fst-italic text-muted-c mb-3' }, ev.note) : null,
        h('div', { class: 'd-flex flex-wrap justify-content-center gap-2' },
            ev.mapsUrl ? h('a', { class: 'btn btn-primary btn-sm rounded-pill px-3', href: ev.mapsUrl, target: '_blank', rel: 'noopener' },
                icon('fa-map-location-dot', 'me-2'), 'Chỉ đường') : null,
            d ? calendarLink(cfg, ctx, ev, `${ev.name} - ${coupleNames(cfg, ctx)}`, 'Lưu lịch', 'btn btn-outline-auto btn-sm rounded-pill px-3') : null,
        ),
    );
};

const renderEvents = (cfg, ctx) => sectionShell('events', { kicker: 'Thời gian & địa điểm', title: 'Sự kiện cưới' },
    ctx.events.length
        ? ctx.events.map((ev) => eventCard(cfg, ev, ctx))
        : h('p', { class: 'text-muted-c' }, 'Thông tin sự kiện sẽ được cập nhật sớm.'),
);

const renderSchedule = (cfg) => {
    const items = cfg.schedule ?? [];
    if (!items.length) {
        return null;
    }
    return sectionShell('schedule', { kicker: 'Lịch trình', title: 'Ngày vui của chúng tôi', alt: true },
        h('div', { class: 'timeline text-start', 'data-aos': 'fade-up' },
            items.map((it) => h('div', { class: 'timeline-item' },
                h('div', { class: 'timeline-time' }, it.time, it.day ? h('div', { class: 'small text-muted-c' }, it.day) : null),
                h('div', { class: 'timeline-icon' }, icon(/^fa-/.test(it.icon ?? '') ? it.icon : 'fa-heart')),
                h('div', { class: 'flex-grow-1' }, it.title),
            )),
        ),
    );
};

const renderCountdown = (cfg, ctx) => {
    if (!ctx.main || !eventDate(ctx.main)) {
        return null;
    }
    const box = (id, label) => h('div', { class: 'col-3 px-1' },
        h('div', { class: 'countdown-box' }, h('div', { class: 'countdown-num', id }, '00'), h('div', { class: 'countdown-label' }, label)));
    return sectionShell('countdown', { kicker: 'Đếm ngược', title: 'Ngày vui đang đến gần' },
        h('div', { class: 'row justify-content-center mx-0', id: 'countdown-boxes' },
            box('day', 'Ngày'), box('hour', 'Giờ'), box('minute', 'Phút'), box('second', 'Giây')),
        h('p', { class: 'mt-3 mb-0 text-muted-c small', id: 'countdown-note' },
            // Thấy sự kiện chính ở cả hai nhà: chỉ ghi ngày, không ghi tên / giờ của riêng một nhà
            (mainIsAmbiguous(ctx.events)
                ? [`${weekday(eventDate(ctx.main))} ${shortDate(eventDate(ctx.main))}`]
                : [ctx.main.name, `${weekday(eventDate(ctx.main))} ${shortDate(eventDate(ctx.main))}`, ctx.main.time ? timeText(eventDate(ctx.main)) : null])
                .filter(Boolean).join(' · ')),
    );
};

const ALBUM_FIRST = 12;
// sizes cho ô lưới 3 cột trong cột thiệp (ô vuông ~108px trên điện thoại). Khai nhỏ hơn bề ngang thật một chút để
// điện thoại màn nét dùng bản 400 (vẫn nét ~2,5 lần) thay vì bản 900 (tới 180 KB mỗi ô).
const GRID_SIZES = '(min-width: 768px) 140px, 23vw';

/** Album: lưới 3 cột, hiện 12 ảnh đầu, nút "Xem thêm"; chạm ảnh mở lightbox có nút trước/sau. */
const renderAlbum = (cfg) => {
    const list = [];
    for (const l of cfg.album?.leaves ?? []) {
        if (l.front) list.push({ src: l.front, alt: l.frontAlt });
        if (l.back) list.push({ src: l.back, alt: l.backAlt });
    }
    if (!list.length) {
        return null;
    }
    const cell = (p, i) => h('div', { class: `album-cell ${i >= ALBUM_FIRST ? 'd-none js-more' : ''}` },
        img(p.src, p.alt || `Ảnh cưới ${i + 1}`, 'album-img', { sizes: GRID_SIZES, group: 'album' }));
    const more = list.length > ALBUM_FIRST
        ? h('button', { type: 'button', class: 'btn btn-outline-auto rounded-pill px-4 mt-3', id: 'album-more' },
            icon('fa-images', 'me-2'), `Xem thêm ${list.length - ALBUM_FIRST} ảnh`)
        : null;
    return sectionShell('album', { kicker: cfg.album?.kicker || 'Khoảnh khắc', title: cfg.album?.title || 'Album ảnh cưới' },
        h('div', { class: 'album-grid', id: 'album-grid' }, list.map(cell)),
        more,
        h('p', { class: 'small text-muted-c mt-2 mb-0' }, 'Chạm vào ảnh để xem lớn, vuốt để xem ảnh khác'),
    );
};

const renderMusic = (cfg) => {
    if (!cfg.music?.src) {
        return null;
    }
    return sectionShell('music', { kicker: 'Bài hát của chúng tôi', title: null },
        h('div', { class: 'card-c d-flex align-items-center gap-3 p-3 text-start mt-2' },
            h('div', { class: 'music-disc spin-button flex-shrink-0', id: 'music-disc' }),
            h('div', { class: 'flex-grow-1' },
                h('div', { class: 'fw-semibold' }, cfg.music.title || 'Nhạc nền'),
                cfg.music.artist ? h('div', { class: 'small text-muted-c' }, cfg.music.artist) : null),
            h('button', { type: 'button', class: 'btn btn-primary rounded-circle', id: 'music-toggle', 'aria-label': 'Bật/tắt nhạc', style: { width: '2.75rem', height: '2.75rem' } },
                icon('fa-pause')),
        ),
    );
};

/** Số tài khoản thật (có chữ số, không phải số giữ chỗ toàn 0 / TODO). */
const hasAccountNo = (a) => {
    const no = String(a?.accountNo ?? '').replace(/\s/g, '');
    return /\d/.test(no) && !/^0+$/.test(no) && !/TODO/i.test(`${no}${a?.bankBin ?? ''}`);
};

const accountCard = (acc, ctx) => {
    const info = `Mung cuoi ${ctx.guestNamePlain || ''}`.trim();
    const qrSrc = acc.qrImage || vietQrUrl(acc, info);
    // Ảnh QR riêng (vd Google Drive) không tải được — hay gặp khi khách đang đăng nhập Google —
    // thì dùng mã VietQR tự sinh từ ngân hàng + số tài khoản
    const hasNo = hasAccountNo(acc);
    const fallback = acc.qrImage && acc.bankBin && hasNo ? vietQrUrl({ ...acc, qrImage: null }, info) : null;
    const onQrError = (e) => {
        const img = e.currentTarget;
        if (fallback && img.getAttribute('src') === img.dataset.qr) {
            img.dataset.qr = fallback;
            img.src = fallback;
        }
    };
    return h('div', { class: 'card-c p-3 mb-3 text-start' },
        h('p', { class: 'fw-semibold mb-1' }, icon('fa-user', 'me-2 text-accent-c'), acc.owner || acc.accountName),
        h('p', { class: 'small mb-1' }, icon('fa-building-columns', 'me-2 text-accent-c'), acc.bankName),
        h('div', { class: 'd-flex justify-content-between align-items-center gap-2 mb-1' },
            // Chỉ có ảnh QR riêng, chưa có số tài khoản: không hiện số giữ chỗ và nút Chép
            hasNo ? h('span', { class: 'account-no' }, acc.accountNo) : null,
            hasNo ? h('button', {
                type: 'button', class: 'btn btn-outline-auto btn-sm rounded-pill py-0 px-2 js-copy', 'data-copy': String(acc.accountNo ?? '').replace(/\s/g, ''),
                'aria-label': 'Chép số tài khoản',
            }, icon('fa-copy', 'me-1'), 'Chép') : null),
        acc.accountName ? h('p', { class: 'small text-muted-c mb-2' }, acc.accountName) : null,
        h('div', { class: 'text-center' },
            h('img', { 'data-qr': qrSrc, src: 'data:,', alt: `Mã QR chuyển khoản ${acc.bankName || ''} ${hasNo ? acc.accountNo : ''}`.trim(), class: 'qr-img js-zoom cursor-pointer', loading: 'lazy', onerror: onQrError }),
            h('p', { class: 'small text-muted-c mt-1 mb-0' }, 'Quét mã bằng ứng dụng ngân hàng bất kỳ')),
    );
};

/**
 * Tài khoản đã điền thật: có ảnh QR riêng, hoặc có ngân hàng và số tài khoản không phải số giữ chỗ
 * (toàn số 0 / TODO). Thiếu ngân hàng thì không tạo được QR VietQR đúng nên không hiện.
 */
const isRealAccount = (a) => !!a && (!!a.qrImage || (!!String(a.bankBin ?? '').trim() && hasAccountNo(a)));

const renderGifts = (cfg, ctx) => {
    // Chưa có tài khoản thật thì ẩn mục mừng cưới (tránh khách quét nhầm QR giữ chỗ)
    const accounts = (cfg.gifts?.accounts ?? []).filter(isRealAccount);
    if (!accounts.length) {
        return null;
    }
    // ctx.side: nhà của khách theo Sheet, hoặc theo link ?ben= khi Sheet không ghi nhà
    const order = ctx.side === 'nha-gai' ? ['nha-gai', 'nha-trai'] : ['nha-trai', 'nha-gai'];
    const families = [...new Set([...order, ...accounts.map((a) => a.family)])];
    const collapsed = cfg.gifts?.collapsed !== false;
    const block = (f) => {
        const list = accounts.filter((a) => a.family === f);
        if (!list.length) return null;
        return h('div', { class: 'mb-2' },
            h('p', { class: 'section-kicker mb-2' }, FAMILY_LABEL[f] ?? f),
            list.map((a) => accountCard(a, ctx)));
    };
    // Khách đã biết nhà (link ?t / ?g hoặc theo Sheet): chỉ hiện tài khoản nhà mình,
    // nhà còn lại để sau nút nhỏ. Link chung / bạn chung: hiện cả hai nhà.
    const own = families.filter((f) => f === ctx.side && accounts.some((a) => a.family === f));
    const rest = own.length ? families.filter((f) => f !== ctx.side) : families;
    const restBlocks = rest.map(block).filter(Boolean);
    const body = h('div', { id: 'gift-body', class: collapsed ? 'collapse' : 'collapse show' },
        h('div', { class: 'pt-3' },
            own.length ? own.map(block) : restBlocks,
            own.length && restBlocks.length ? [
                h('button', {
                    type: 'button', class: 'btn btn-primary rounded-pill px-4 py-2 fw-semibold shadow-sm mt-1 mb-2', id: 'gift-other-toggle',
                    'aria-expanded': 'false', 'aria-controls': 'gift-other',
                }, icon('fa-qrcode', 'me-2'), `Xem mã QR ${rest.map((f) => (FAMILY_LABEL[f] ?? f).toLowerCase()).join(', ')}`),
                h('div', { id: 'gift-other', class: 'd-none pt-2' }, restBlocks),
            ] : null));
    return sectionShell('gifts', { kicker: 'Mừng cưới', title: 'Hộp mừng cưới', alt: true },
        h('p', { class: 'px-2' }, `Sự hiện diện của ${ctx.khach} là món quà quý giá nhất với chúng tôi. Trường hợp không thể đến dự, xin mời xem thông tin mừng cưới dưới đây.`),
        collapsed ? h('button', {
            type: 'button', class: 'btn btn-outline-auto rounded-pill px-3', 'data-bs-toggle': 'collapse', 'data-bs-target': '#gift-body',
            'aria-expanded': 'false', 'aria-controls': 'gift-body', id: 'gift-toggle',
        }, icon('fa-gift', 'me-2'), 'Xem thông tin mừng cưới') : null,
        body,
    );
};

const renderEnding = (cfg, ctx) => h('section', { id: 'ending', class: 'bg-page text-center pb-5' },
    img(cfg.photos?.ending, `Ảnh cưới ${coupleNames(cfg, ctx)}`, 'hero-photo mb-4'),
    h('p', { class: 'px-2', style: { fontSize: '1.05rem' }, id: 'thank-you-text' }, fill(text(cfg, ctx, 'thankYou'), ctx.khach)),
    h('h2', { class: 'font-esthetic my-3', style: { fontSize: '3rem', color: 'var(--c-strong)' } }, coupleNames(cfg, ctx)),
    h('div', { class: 'd-flex justify-content-center' }, ornament(cfg, true)),
    h('hr', { class: 'my-4', style: { borderColor: 'var(--c-line)' } }),
    h('p', { class: 'footer-credit mb-0' },
        'Thiệp dựa trên mẫu mã nguồn mở ',
        h('a', { href: 'https://github.com/dewanakl/undangan', target: '_blank', rel: 'noopener' }, 'undangan'),
        ' của dewanakl (MIT)'),
);

const NAV = [
    ['hero', '#home', 'fa-house', 'Trang đầu'],
    ['couple', '#couple', 'fa-user-group', 'Cặp đôi'],
    ['events', '#events', 'fa-calendar-check', 'Sự kiện'],
    ['album', '#album', 'fa-images', 'Album'],
    ['gifts', '#gifts', 'fa-gift', 'Mừng cưới'],
    ['rsvp', '#rsvp', 'fa-envelope-circle-check', 'Xác nhận'],
    ['wishes', '#wishes', 'fa-comments', 'Lời chúc'],
];

const NAV_PRIORITY = ['hero', 'events', 'gifts', 'rsvp', 'wishes', 'couple', 'album'];
const NAV_MAX = 6;

export const renderNavbar = (present) => {
    const list = document.getElementById('navbar-list');
    // Tối đa NAV_MAX mục cho vừa màn hình điện thoại; ưu tiên theo NAV_PRIORITY, hiển thị theo thứ tự trang.
    const keep = new Set(NAV_PRIORITY.filter((k) => present.has(k)).slice(0, NAV_MAX));
    const items = NAV.filter(([k]) => keep.has(k));
    if (items.length < 2) {
        document.getElementById('navbar-menu')?.remove();
        return;
    }
    list.replaceChildren(...items.map(([, href, ic, label]) => h('li', { class: 'nav-item' },
        h('a', { class: 'nav-link', href }, icon(ic), h('span', { class: 'd-block', style: { fontSize: '0.68rem' } }, label)))));
};

/**
 * Màn hình máy tính: cột trái trình chiếu ảnh phóng (photos.desktop), mỗi ảnh hiện trọn khung
 * trên nền chính ảnh đó làm mờ, chuyển ảnh mỗi 6 giây; chữ tên cô dâu chú rể ở dưới.
 */
export const renderDesktopSide = (cfg, ctx) => {
    const side = document.getElementById('desktop-side');
    if (!side) {
        return;
    }
    const d = ctx.main ? eventDate(ctx.main) : null;
    const refs = (cfg.photos?.desktop?.length ? cfg.photos.desktop : [cfg.photos?.hero]).filter(Boolean);
    // Cột ảnh này chỉ hiện từ 768px: trên điện thoại không tải trước (và màn tải không phải chờ) ảnh nào của nó
    const shownNow = !!window.matchMedia?.('(min-width: 768px)').matches;
    // Các ảnh sau chưa gắn địa chỉ (data-src): các slide chồng lên nhau nên "lazy" không có tác dụng, trình duyệt sẽ
    // tải cả 7 ảnh lớn ngay. Chỉ tải ảnh đang chiếu và ảnh kế tiếp.
    const slides = refs.map((ref, i) => {
        const attrs = photoAttrs(ref, '66vw');
        const a = i === 0
            ? { ...attrs, loading: shownNow ? 'eager' : 'lazy' }
            : { 'data-src': attrs.src, 'data-srcset': attrs.srcset ?? null, sizes: attrs.sizes ?? null, width: attrs.width ?? null, height: attrs.height ?? null };
        return h('div', { class: `side-slide ${i === 0 ? 'is-active' : ''}`, 'aria-hidden': 'true' },
            h('img', { ...a, alt: '', class: 'side-bg', decoding: 'async' }),
            h('img', { ...a, alt: '', class: 'side-fg', decoding: 'async' }));
    });
    const load = (k) => slides[k]?.querySelectorAll('img[data-src]').forEach((im) => {
        if (im.dataset.srcset) im.srcset = im.dataset.srcset;
        im.src = im.dataset.src;
        im.removeAttribute('data-src');
        im.removeAttribute('data-srcset');
    });
    const dots = slides.length > 1 ? slides.map((_, i) => h('span', { class: i === 0 ? 'is-active' : '' })) : [];
    side.replaceChildren(
        h('div', { class: 'side-show' }, ...slides),
        h('div', { class: 'side-shade', 'aria-hidden': 'true' }),
        h('div', { class: 'side-caption text-center' },
            h('div', { class: 'd-flex justify-content-center mb-2' }, ornament(cfg, true)),
            h('p', { class: 'side-kicker mb-2' }, `Trân trọng kính mời ${ctx.khach}`),
            h('h2', { class: 'font-esthetic side-names mb-2' }, coupleNames(cfg, ctx)),
            d ? h('p', { class: 'side-date mb-1' }, longDate(d)) : null,
            ctx.main?.lunar ? h('p', { class: 'side-lunar mb-0' }, `(${ctx.main.lunar})`) : null,
            dots.length ? h('div', { class: 'side-dots' }, ...dots) : null),
    );
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (slides.length < 2 || reduce) {
        return;
    }
    let i = 0;
    // Màn hình lớn: tải trước ảnh kế tiếp sau vài giây (khi bìa / ảnh đầu đã tải xong)
    setTimeout(() => side.offsetWidth && load(1), 4000);
    setInterval(() => {
        if (document.hidden || !side.offsetWidth) {
            return; // màn hình nhỏ (cột ảnh ẩn) hoặc tab ẩn: không đổi ảnh
        }
        slides[i].classList.remove('is-active');
        dots[i].classList.remove('is-active');
        i = (i + 1) % slides.length;
        load(i);
        load((i + 1) % slides.length);
        slides[i].classList.add('is-active');
        dots[i].classList.add('is-active');
    }, 6000);
};

/**
 * Dựng toàn bộ <main> theo thứ tự config.sections.
 * @param {object} cfg
 * @param {object} ctx { guest, khach, events, main, forms: {rsvp: fn, wishes: fn} }
 * @returns {Set<string>} các phần đã dựng
 */
export const renderMain = (cfg, ctx) => {
    const builders = {
        hero: renderHero,
        invitation: renderInvitation,
        couple: renderCouple,
        events: renderEvents,
        schedule: renderSchedule,
        countdown: renderCountdown,
        album: renderAlbum,
        music: renderMusic,
        gifts: renderGifts,
        rsvp: ctx.forms.rsvp,
        wishes: ctx.forms.wishes,
        ending: renderEnding,
    };
    // Ảnh chèn giữa: lần lượt đặt sau các phần này (nếu có).
    // Đặt xen giữa các phần có ô nhập / nút bấm để trang cân đối giữa ảnh và phần tương tác.
    const breakAfter = ['couple', 'countdown', 'gifts', 'rsvp', 'schedule'];
    const middle = [...(cfg.photos?.middle ?? [])];

    const main = document.getElementById('main');
    const present = new Set();
    const nodes = [];
    for (const key of cfg.sections ?? []) {
        const fn = builders[key];
        if (!fn) {
            continue;
        }
        const node = fn(cfg, ctx);
        if (!node) {
            continue;
        }
        present.add(key);
        nodes.push(node);
        if (breakAfter.includes(key) && middle.length) {
            const src = middle.shift();
            nodes.push(h('div', { class: 'bg-page' }, img(src, 'Ảnh cưới', 'photo-break')));
        }
    }
    main.replaceChildren(...nodes);
    return present;
};

export { plainDate };
