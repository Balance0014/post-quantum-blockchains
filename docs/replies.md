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

## Listing bar outcomes

Rules: https://balance0014.github.io/post-quantum-blockchains/listing/ (Chinese: `/zh/listing/`). The label on the issue is set to the matching step: `status: under watch`, `status: listed` or `status: declined`. Never call a project safe, and never describe a decision as a rating.

### Under watch (some of the five points are met)

> Thanks. {name} is now under watch: its page is up, marked "Under watch", and it is in the Watchlist block below the main table: https://balance0014.github.io/post-quantum-blockchains/chains/{id}/
>
> Still missing: {list the points from the rules page, one line each}. When they are met and checked, it is listed; it is reviewed again after 90 days under watch. Listing is free and is not a recommendation or a rating.

中文:

> 谢谢。{名称} 现在进了观察名单：页面已上线，标「观察中」，在主表下面的「观察名单」里：https://balance0014.github.io/post-quantum-blockchains/zh/chains/{id}/
>
> 还缺：{逐条写规则页上的哪几点}。齐了并核过之后正式收录；观察满 90 天会再核一次。收录免费，不代表推荐，也不是评级。

### Listed (all five points met)

Use "Included" above, and add: "It was checked against the five points of the listing rules on {date}."

### Declined

> Thanks for the submission. We can't list {name}: {the one rule that applies, quoted from the rules page}. Nothing about it will appear on the site. You can appeal once with a new public source within 3 days; we answer within 3 days of that. We don't review it again without something new.

中文:

> 谢谢提交。{名称} 暂时不能收录：{适用的那一条规则，照规则页原文}。站上不会出现它的任何内容。可以在 3 天内带新的公开出处申诉一次，我们 3 天内答复；没有新材料不会再审。

### Missing material (the automatic reply already lists what is missing)

> Thanks. To go on, we still need: {the items the automatic reply names}. Edit the issue or reply here with the links; the automatic check runs again and updates its reply. If nothing arrives in 14 days we close this issue; you can reopen it later.

中文:

> 谢谢。要继续往下走，还缺：{自动回复里列的几项}。请编辑 issue，或在这里回复链接；自动检查会再跑一次并更新它的回复。14 天内没有补充，我们会先关闭这条，之后可以重开。

### Duplicate submission

> This is the same project as #{n}, so we follow that one and close this issue. Please add anything new there.

中文:

> 这和 #{n} 是同一个项目，我们以那一条为准，先关闭这条。有新的内容请补在那条里。

### Removed (a listed or watched project that meets a decline rule)

> {name} was removed on {date}: {the rule}. The Changes page records the fact and its source, and the old address shows a short note. Nothing is said beyond what the source shows.

中文:

> {名称} 已于 {日期} 移出：{规则}。「动态」页记录事实和出处，旧地址会显示一页说明。除了出处里能看到的，不多说。

### Wallets, libraries, standards and papers

> This is not a network, so the 90-day mainnet point does not apply. It goes to the resources list (docs/resources.md) once its sources check out.

中文:

> 这不是一个网络，所以主网满 90 天这一条不适用。出处核过后会放进资源清单（docs/resources.md）。
