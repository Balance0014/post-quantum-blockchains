"""The words in the top menu are the words of the page they lead to (0.7.55: "Progress board" led to a page called "Make an image").

Every menu entry is compared with the heading of its page. Where the two differ on purpose, the pair stands in SHORT; a change of either
one alone fails here until somebody has read both again."""
import re
import unittest
from html import unescape

import built  # tests/built.py: the one built site

ROOT_PATH = '/post-quantum-blockchains/'
# page: (menu, how the heading starts; a month or a day may follow), English and Chinese
SHORT = {
    'attention/': (('Attention', 'Quantum attention on X, '), ('量子关注度', 'X 上的量子讨论，')),
    'quantum-address-check/': (('Check a wallet address', "Quantum address checker: is my wallet's public key exposed?"), ('查一个钱包地址', '地址公钥自查：我的钱包地址公开公钥了吗？')),
    'quantum-resistant-blockchains/': (('Quantum-resistant blockchains', 'Which cryptocurrencies are quantum resistant? The list ('), ('抗量子区块链名单', '抗量子币和区块链有哪些？名单（')),
    'milestones/': (('Mainnet timeline', 'When post-quantum signatures reached mainnet'), ('主网时间线', '抗量子签名哪天上了主网')),
    'data/': (('Data', 'Data, API and embeds'), ('数据', '数据、接口和嵌入')),
    'about/': (('About', 'About this tracker'), ('关于我们', '关于这份进度表')),
}


def text(x):
    return re.sub(r'\s+', ' ', unescape(re.sub('<[^>]+>', '', x))).strip()


def menu(html):
    """(page, words) of every entry of the menu that opens a page of its own."""
    m = html[html.index('id="mnav"'):]
    for u, t in re.findall(r'<a [^>]*?href="([^"#]+)"[^>]*>(.*?)</a>', m[:m.index('</header>')], re.S):
        if ROOT_PATH not in u:
            continue  # the repository
        yield re.sub(r'^.*?' + ROOT_PATH + '(zh/)?', '', u).split('?')[0], text(t)


class MenuTitles(unittest.TestCase):
    def test_each_entry_and_its_page_say_the_same(self):
        site, seen = built.site(), set()
        for z, pre in enumerate(('', 'zh/')):
            for page, says in menu((site / pre / 'index.html').read_text(encoding='utf-8')):
                h1 = text(re.search(r'<h1[^>]*>(.*?)</h1>', (site / pre / page / 'index.html').read_text(encoding='utf-8'), re.S)[1])
                seen.add(page)
                with self.subTest(page=pre + page):
                    if says == h1:
                        continue
                    self.assertIn(page, SHORT, f'the menu says "{says}", the page "{h1}": give both the same words, or add the pair to SHORT')
                    want, head = SHORT[page][z]
                    self.assertEqual(says, want)
                    self.assertTrue(h1.startswith(head), f'the page is now called "{h1}": does "{says}" still name it?')
        self.assertGreater(len(seen), 10, 'the menu was read')
        self.assertLessEqual(set(SHORT), seen, 'a pair whose entry left the menu')


if __name__ == '__main__':
    unittest.main()
