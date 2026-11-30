// Lọc cơ bản từ ngữ thô tục / có ý phá trong lời chúc (tiếng Việt và tiếng Anh).
// Dùng ở 2 chỗ: chặn khi khách gửi lời chúc, và ẩn lời chúc không phù hợp khi hiển thị
// (phòng khi ai đó gửi thẳng lên Google Sheet). Bản tương tự nằm trong apps-script/Code.gs (BAD_WORDS_*).
// Không thể bắt hết mọi cách viết lách luật — chủ thiệp vẫn có thể bỏ tick cột "Hiện" trong Sheet.
// Muốn thêm / bớt từ: sửa 2 danh sách dưới (và danh sách tương ứng trong Code.gs).

// So khớp nguyên từ, giữ nguyên dấu (tránh bắt nhầm: "lớn" ≠ "lồn", "đèo" ≠ "đéo", "các" ≠ "cặc").
export const VI_WORDS = [
    'địt', 'đjt', 'đụ má', 'đụ mẹ', 'đéo', 'lồn', 'buồi', 'cặc', 'đĩ', 'đỹ', 'điếm', 'phò', 'cave',
    'đm', 'đmm', 'đcm', 'đkm', 'đmcs', 'vãi lồn', 'vãi đái', 'vãi', 'óc chó', 'đồ chó', 'thằng chó', 'con chó cái',
    'mẹ mày', 'má mày', 'bố mày', 'cha mày', 'tổ cha', 'tiên sư', 'khốn nạn', 'mất dạy', 'súc vật', 'đồ ngu', 'ngu',
    'ngu học', 'đần', 'điên à', 'cút', 'chết sớm', 'chết tiệt',
    'ly hôn', 'ly dị', 'bỏ nhau', 'cắm sừng', 'ngoại tình', 'tiểu tam', 'đổ vỏ', 'đám ma', 'đám tang',
];
// Viết tắt / không dấu và tiếng Anh (so trên bản đã bỏ dấu, nguyên từ).
// Không đưa vào các chữ dễ trùng lời chúc bình thường: "vc" (vợ chồng), "du ma" (dù mà / đủ mà), "do cho" (đồ cho)...
export const ASCII_WORDS = [
    'dm', 'dmm', 'dcm', 'dkm', 'dmcs', 'dit', 'ditme', 'dit me', 'dit cu', 'djt', 'dume', 'duma',
    'vcl', 'vkl', 'vl', 'vcc', 'clgt', 'cmm', 'cmn', 'ccmm', 'loz', 'me may', 'ly hon', 'cam sung',
    'fuck', 'fck', 'fuk', 'fuq', 'fking', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bastard',
    'asshole', 'ass', 'dick', 'cock', 'pussy', 'cunt', 'slut', 'whore', 'wtf', 'stfu', 'gtfo', 'damn',
    'retard', 'idiot', 'stupid', 'moron', 'dumb', 'loser', 'sucker', 'jerk', 'porn', 'sex', 'sexy', 'nude', 'nigga',
    'nigger', 'divorce', 'die', 'kill', 'hate you', 'go to hell',
];
// Bắt cả khi viết tách từng chữ: "f.u.c.k", "s h i t", "đ.ị.t"
const COMPACT = ['fuck', 'shit', 'bitch', 'cunt', 'motherfuck', 'địt', 'đéo', 'lồn', 'buồi', 'cặc'];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
const BOUND = '[^\\p{L}\\p{N}]';
const toRe = (words) => new RegExp(`(^|${BOUND})(${words.map((w) => w.replace(/ /g, `${BOUND}+`)).join('|')})(?=$|${BOUND})`, 'u');

const squeeze = (s) => s.replace(/(\p{L})\1+/gu, '$1'); // "fuuuck" → "fuck"
const noDouble = (w) => squeeze(w) === w; // từ không có chữ đôi mới so trên bản đã ép ("ass" ép thành "as" sẽ bắt nhầm)
const base = (s) => String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/(\p{L})\*+(?=\p{L})/gu, '$1') // "f*ck" → "fck"
    .replace(/[0134578@$!]/g, (c) => LEET[c] ?? c);
const unaccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').normalize('NFC');

const RE_VI = toRe(VI_WORDS);
const RE_VI_SQ = toRe(VI_WORDS.filter(noDouble));
const RE_ASCII = toRe(ASCII_WORDS);
const RE_ASCII_SQ = toRe(ASCII_WORDS.filter(noDouble));
const SINGLES = /(?:^|[^\p{L}])(\p{L}(?:[^\p{L}\p{N}]+\p{L}(?!\p{L})){2,})/gu;

/** true nếu một trong các đoạn chữ có từ thô tục / có ý phá. */
export const hasBadWords = (...texts) => texts.some((t) => {
    const s = base(t);
    if (!s.trim()) return false;
    const plain = unaccent(s);
    if (RE_VI.test(s) || RE_VI_SQ.test(squeeze(s)) || RE_ASCII.test(plain) || RE_ASCII_SQ.test(squeeze(plain))) return true;
    // Chỉ ghép các chữ cái đứng lẻ liền nhau (tránh bắt nhầm qua ranh giới 2 từ bình thường)
    return (s.match(SINGLES) ?? []).some((m) => {
        const joined = squeeze(m.replace(/[^\p{L}]/gu, ''));
        return COMPACT.some((w) => joined.includes(w));
    });
});
