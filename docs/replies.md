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

## Listing bar: the replies

A submitter gets three things and no more. (1) The automatic receipt when the issue is opened; the robot updates that same comment when the submitter edits the issue or adds links, and never posts a second one. (2) One result reply: listed, pending listing or declined. (3) One more reply only if the status later changes (moved up to listed, or removed). We do not chase for missing material and we do not close an issue for waiting. The label on the issue shows the step in between (`status: received`, `status: waiting for material`, `status: pending listing`, `status: listed`, `status: declined`); set the label when you send the result.

Rules: https://balance0014.github.io/post-quantum-blockchains/listing/ (Chinese: `/zh/listing/`). Never call a project safe, and never describe a decision as a rating. If the submitter asks or appeals, answer as usual.

### Listed (the three tests met)

Use "Included" above, and add: "It was checked against the three tests of the listing rules on {date}."

### Pending listing (a test is not met yet)

> Thanks. {name} is now pending listing: its page is up, marked "Pending listing", and it is in the Pending listing block below the main table: https://balance0014.github.io/post-quantum-blockchains/chains/{id}/
>
> Still missing: {the tests from the rules page, one line each} and the date it is eligible. When they are met and checked, it is listed; it is reviewed again after <!--r:pending_days-->90<!--/r--> days pending listing. Listing is free and is not a recommendation or a rating.

中文:

> 谢谢。{名称} 现在进了待收录名单：页面已上线，标「待收录」，在主表下面的「待收录名单」里：https://balance0014.github.io/post-quantum-blockchains/zh/chains/{id}/
>
> 还缺：{逐条写规则页上的哪几点}。齐了并核过之后正式收录；待收录满 <!--r:pending_days-->90<!--/r--> 天会再核一次。收录免费，不代表推荐，也不是评级。

### Declined

> Thanks for the submission. We can't list {name}: {the one rule that applies, quoted from the rules page}. Nothing about it will appear on the site. <!--r:appeal.en-->After a decline you can appeal once with a new source, and we answer within 3 days.<!--/r--> We don't review it again without something new.

中文:

> 谢谢提交。{名称} 暂时不能收录：{适用的那一条规则，照规则页原文}。站上不会出现它的任何内容。<!--r:appeal.zh-->被拒后可以申诉一次，要带新出处，3 天内答复。<!--/r-->没有新材料不会再审。

### Status changed (moved up to listed, or removed)

> Update: {name} {is now listed: {page link} | was removed on {date}: {the rule}. The Changes page records the fact and its source, and the old address shows a short note}.

中文:

> 更新：{名称} {已正式收录：{页面链接} | 已于 {日期} 移出：{规则}。「动态」页记录事实和出处，旧地址会显示一页说明}。
