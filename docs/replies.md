# Reply templates for listing and correction issues

The maintainer replies in the language of the issue. Replace each `{…}`; `{id}` is the chain's id in `data/chains.json`.
Chinese issues use the addresses under `/zh/`.

## Included (after the pull request is merged and the chain page is live)

> Thanks, {name} is now listed at stage {N} ({stage name}): https://balance0014.github.io/post-quantum-blockchains/chains/{id}/
>
> The stage follows the published rules (docs/stages.md); the page cites the source for each line. If the project ships
> the next step, open a correction with the source and we will review it within 2 days.
>
> Ready image for X or Telegram (pick the size, add your handle if you like, then Download):
> https://balance0014.github.io/post-quantum-blockchains/make/?k=chain&c={id}
> For the first 14 days the image and the page show "Newly listed".
>
> Badge for your README or website (it updates when the stage changes and links back to the page):
>
> ```markdown
> {the Markdown code from the chain page, section "For the project team"}
> ```

中文:

> 谢谢，{名称} 已收录，现在是阶段 {N}（{阶段名}）：https://balance0014.github.io/post-quantum-blockchains/zh/chains/{id}/
>
> 阶段按公开规则（docs/stages.md）定，页面上每一行都有出处。项目有了下一步进展，带出处开一个纠错，我们 2 天内回复。
>
> 发 X 或电报的现成图（选尺寸、可加你的署名，然后下载）：
> https://balance0014.github.io/post-quantum-blockchains/zh/make/?k=chain&c={id}
> 收录后 14 天内，图和页面上都带「新收录」。
>
> 放进 README 或官网的徽章（阶段变了自动更新，并链回本页）：
>
> ```markdown
> {链页「给项目方」一节里的 Markdown 代码}
> ```

## Corrected

> Fixed: {what changed}, from {source}. The page shows it now: https://balance0014.github.io/post-quantum-blockchains/chains/{id}/
> {If the stage moved:} The stage change has a ready image for X and Telegram on the page for 7 days, and on /changes/.

中文:

> 已改：{改了什么}，依据 {出处}。页面已更新：https://balance0014.github.io/post-quantum-blockchains/zh/chains/{id}/
> {阶段变了的话：}这次阶段变化 7 天内在链页和「最新进展」页都有发 X 和电报的现成图。

Words: say "stage {N}" and the stage name only, never "certified", "secure", "rated" or "approved".
