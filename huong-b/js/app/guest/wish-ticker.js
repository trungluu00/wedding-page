// Lời chúc hiện khi khách mở thiệp: thẻ thông báo ở góc trên, kiểu "đẩy" — lời chúc mới hiện ở trên cùng,
// đẩy lời chúc trước xuống dưới; luôn có tối đa 2 thẻ. Hết danh sách thì trộn lại và chạy lại từ đầu (lặp vòng).
// Bấm thẻ để tới sổ lưu bút, bấm × để tắt.
// Tạm dừng khi tab ẩn, đang mở ảnh / modal, đang xem sổ lưu bút, hoặc khách đang gõ vào ô nhập.
import { util } from '../../common/util.js';

const FIRST_DELAY_MS = 2000;
const EVERY_MS = 3000; // cứ 3 giây có thêm một lời chúc
const LIFE_MS = 6500; // mỗi thẻ ở lại ~6 giây (nên thường thấy 2 thẻ cùng lúc)
const VISIBLE = 2;

const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
};

export const wishTicker = () => {
    const { h, icon } = util;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let zone = null;
    let stack = null;
    let timer = null;
    let stopped = false;
    let list = [];
    let shown = 0;
    let guestbookVisible = false;

    const stop = () => {
        stopped = true;
        clearTimeout(timer);
        zone?.remove();
        zone = null;
        stack = null;
    };

    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
    const paused = () => document.hidden || guestbookVisible || typing() || !!document.querySelector('.modal.show');
    const toBook = () => document.getElementById('wishes')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });

    /** Cho thẻ mờ đi rồi gỡ hẳn. */
    const dismiss = (card) => {
        if (!card || card.classList.contains('is-out')) return;
        card.classList.add('is-out');
        card.classList.remove('is-in');
        setTimeout(() => {
            card.remove();
        }, reduceMotion ? 0 : 400);
    };

    const show = () => {
        if (stopped || !stack) {
            return;
        }
        if (paused()) {
            timer = setTimeout(show, 1000);
            return;
        }
        if (shown >= list.length) {
            // Hết một vòng: trộn lại rồi chạy tiếp từ đầu (tránh lặp đúng lời chúc vừa hiện)
            const last = list[list.length - 1];
            shuffle(list);
            if (list.length > 1 && list[0] === last) [list[0], list[1]] = [list[1], list[0]];
            shown = 0;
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

        // Đẩy: ghi lại vị trí các thẻ cũ, chèn thẻ mới lên đầu, rồi cho thẻ cũ trượt mượt xuống chỗ mới (FLIP)
        const old = [...stack.children].filter((c) => !c.classList.contains('is-out'));
        const before = old.map((c) => c.getBoundingClientRect().top);
        stack.prepend(card);
        old.forEach((c, i) => {
            c.classList.add('is-old');
            if (reduceMotion) return;
            const dy = before[i] - c.getBoundingClientRect().top;
            c.style.transition = 'none';
            c.style.transform = `translateY(${dy}px)`;
        });
        old.slice(VISIBLE - 1).forEach(dismiss);
        requestAnimationFrame(() => requestAnimationFrame(() => {
            card.classList.add('is-in');
            old.forEach((c) => {
                c.style.transition = '';
                c.style.transform = '';
            });
        }));
        setTimeout(() => dismiss(card), LIFE_MS);
        timer = setTimeout(show, EVERY_MS);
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
        shuffle(list);
        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entries) => {
                guestbookVisible = entries.some((en) => en.isIntersecting);
            }).observe(book);
        }
        stack = h('div', { class: 'wish-ticker-stack' });
        zone = h('div', { class: 'wish-ticker-zone', 'aria-live': 'polite' }, stack);
        col.insertBefore(zone, col.firstChild);
        timer = setTimeout(show, FIRST_DELAY_MS);
    };

    return { start, stop };
};
