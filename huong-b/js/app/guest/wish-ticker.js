// Lời chúc hiện khi khách mở thiệp, 2 kiểu chạy song song cho không khí rộn ràng:
//  1. Thẻ trên đầu cột nội dung: lần lượt từng lời chúc (tên + 2 dòng lời chúc), bấm để tới sổ lưu bút, × để tắt.
//  2. Dòng bong bóng phía dưới (kiểu bình luận livestream): lời chúc ngắn nối nhau đẩy lên, tối đa 3 dòng.
// Cả hai tạm dừng khi tab ẩn, đang mở ảnh / modal, đang xem sổ lưu bút, hoặc khách đang gõ vào ô nhập.
import { util } from '../../common/util.js';

const FIRST_DELAY_MS = 2000;
const SHOW_MS = 4000;
const GAP_MS = 1500;
const MAX_ITEMS = 12; // thẻ trên: số lời chúc tối đa mỗi lần mở thiệp

const STREAM_FIRST_MS = 3500;
const STREAM_EVERY_MS = 2200; // cứ ~2 giây đẩy thêm một bong bóng
const STREAM_LIFE_MS = 6500; // mỗi bong bóng ở lại ~6 giây rồi mờ đi
const STREAM_VISIBLE = 3;
const STREAM_ROUNDS = 2; // chạy hết danh sách 2 vòng rồi dừng

export const wishTicker = () => {
    const { h, icon } = util;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let zone = null;
    let streamZone = null;
    let stream = null;
    let timer = null;
    let streamTimer = null;
    let stopped = false;
    let list = [];
    let shown = 0;
    let streamed = 0;
    let guestbookVisible = false;

    const stopStream = () => {
        clearTimeout(streamTimer);
        streamZone?.remove();
        streamZone = null;
        stream = null;
    };

    const stop = () => {
        stopped = true;
        clearTimeout(timer);
        zone?.remove();
        zone = null;
        stopStream();
    };

    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
    const paused = () => document.hidden || guestbookVisible || typing() || !!document.querySelector('.modal.show');
    const toBook = () => document.getElementById('wishes')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });

    const show = () => {
        if (stopped || !zone) {
            return;
        }
        if (shown >= Math.min(MAX_ITEMS, list.length)) {
            zone.remove();
            zone = null;
            return;
        }
        if (paused()) {
            timer = setTimeout(show, GAP_MS);
            return;
        }
        const w = list[shown++];
        const close = h('button', {
            type: 'button',
            class: 'wish-ticker-close',
            'aria-label': 'Tắt lời chúc',
            onclick: (e) => {
                e.stopPropagation();
                stop();
            },
        }, icon('fa-xmark'));
        const card = h('div', { class: 'wish-ticker-card', onclick: toBook },
            h('span', { class: 'wish-ticker-icon' }, icon('fa-heart')),
            h('div', { class: 'wish-ticker-body' },
                h('p', { class: 'wish-ticker-author' }, w.author, w.relation ? h('span', { class: 'wish-ticker-rel' }, ` · ${w.relation}`) : null),
                h('p', { class: 'wish-ticker-text' }, w.text)),
            close);
        zone.replaceChildren(card);
        requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('is-in')));
        timer = setTimeout(() => {
            card.classList.remove('is-in');
            timer = setTimeout(show, reduceMotion ? GAP_MS : GAP_MS + 400);
        }, SHOW_MS);
    };

    const ICONS = ['fa-heart', 'fa-champagne-glasses', 'fa-gift', 'fa-star'];
    const push = () => {
        if (stopped || !stream) {
            return;
        }
        if (streamed >= list.length * STREAM_ROUNDS) {
            // để các bong bóng cuối mờ hết rồi gỡ hẳn
            streamTimer = setTimeout(stopStream, STREAM_LIFE_MS);
            return;
        }
        if (paused()) {
            stream.querySelectorAll('.wish-bubble').forEach((b) => b.classList.add('is-out'));
            streamTimer = setTimeout(push, STREAM_EVERY_MS);
            return;
        }
        // Bắt đầu từ giữa danh sách để không trùng lời chúc đang hiện ở thẻ trên
        const w = list[(Math.floor(list.length / 2) + streamed) % list.length];
        const n = streamed++;
        const bubble = h('div', { class: 'wish-bubble' },
            h('span', { class: 'wish-bubble-icon' }, icon(ICONS[n % ICONS.length])),
            h('span', { class: 'wish-bubble-text' }, h('strong', null, w.author), ` ${w.text}`));
        stream.append(bubble);
        const live = [...stream.querySelectorAll('.wish-bubble:not(.is-out)')];
        live.slice(0, Math.max(0, live.length - STREAM_VISIBLE)).forEach((b) => b.classList.add('is-out'));
        requestAnimationFrame(() => requestAnimationFrame(() => bubble.classList.add('is-in')));
        setTimeout(() => bubble.classList.add('is-out'), STREAM_LIFE_MS);
        // gỡ các bong bóng đã mờ sau hiệu ứng
        setTimeout(() => stream?.querySelectorAll('.wish-bubble.is-out').forEach((b) => {
            if (b !== bubble) b.remove();
        }), 600);
        streamTimer = setTimeout(push, STREAM_EVERY_MS + Math.round(Math.random() * 700));
    };

    /**
     * @param {Array<{author: string, relation?: string, text: string}>} wishes
     */
    const start = (wishes) => {
        const book = document.getElementById('wishes');
        const col = document.getElementById('main')?.parentElement;
        list = (wishes ?? []).filter((w) => w && w.author && w.text).slice(0, 40);
        if (!book || !col || !list.length || zone) {
            return;
        }
        // Trộn thứ tự để mỗi lần mở thiệp thấy lời chúc khác nhau
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entries) => {
                guestbookVisible = entries.some((en) => en.isIntersecting);
            }).observe(book);
        }
        zone = h('div', { class: 'wish-ticker-zone', 'aria-live': 'polite' });
        col.insertBefore(zone, col.firstChild);
        timer = setTimeout(show, FIRST_DELAY_MS);

        if (list.length >= 2) {
            stream = h('div', { class: 'wish-stream', 'aria-hidden': 'true' });
            streamZone = h('div', { class: 'wish-stream-zone' }, stream);
            col.insertBefore(streamZone, document.getElementById('navbar-menu'));
            streamTimer = setTimeout(push, STREAM_FIRST_MS);
        }
    };

    return { start, stop };
};
