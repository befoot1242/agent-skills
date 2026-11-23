// 見本（references/bug-samples.md のサンプル1）: node examples/build-sample.js → sample.pptx
const fs = require("fs");
const { createDeck } = require("../scripts/deck-kit.js");
const D = createDeck(JSON.parse(fs.readFileSync(__dirname + "/theme.json", "utf8")));
const T = D.T;

D.part("表紙");
D.cover("受注日のずれに関するご報告", "0:00〜8:59の受注が前日扱いになる不具合", "2026年11月　開発チーム（数値はすべて例）");

// SUM-1
D.part("サマリー");
let s = D.content("0〜9時の受注が前日扱いになっていました", { tag: "SUM-1", lead: "受注日で検索すると、0:00〜8:59の受注が前日の結果に出る。経理の日次締め帳票も同様。" });
const sum = [
  ["事象・影響", "issue", "受注 約1,200件の受注日がずれて表示\n日次売上帳票 3日分"],
  ["原因", "issue", "サーバ（UTC）の現在日時で受注日を決めていた"],
  ["真因", "warn", "日時の扱いが設計標準に無い\n日付の境界がテスト観点に無い"],
  ["対策", "tobe", "日本時間で受注日を決めるよう修正\nデータ補正済み"],
  ["横展開結果", "plain", "3観点・96件を調査\n要修正 14件（対応中）\n要確認 3件"],
];
sum.forEach(([h, k, b], i) => {
  const x = 0.6 + i * 2.45;
  D.card(s, x, 1.85, 2.3, 3.4, k === "plain" ? "plain" : k);
  D.pill(s, h, x + 0.15, 2.0, 2.0, k === "plain" ? "navy" : k);
  D.text(s, b, x + 0.15, 2.55, 2.0, 2.5, { fontSize: 14 });
});
D.text(s, "今後：要修正14件を 12/10・12/24 のリリースで修正、要確認3件は 12/3 までに判定", 0.6, 5.55, 12.1, 0.4, { fontSize: 14, bold: true, color: T.primary });

// CAU-2
D.part("原因");
s = D.content("原因：サーバのタイムゾーン（UTC）で日付を決めていた", { tag: "CAU-2" });
D.code(s, [
  "public Order create(OrderRequest req) {",
  "    Order o = new Order();",
  { t: "    o.setOrderDate(LocalDateTime.now().toLocalDate());", k: "del" },
  { t: "    o.setOrderDate(LocalDate.now(ZoneId.of(\"Asia/Tokyo\")));", k: "add" },
  "    o.setCustomerId(req.getCustomerId());",
  "    return repository.save(o);",
  "}",
], 0.6, 1.4, 7.2, { title: "OrderService.java", rowH: 0.36 });
[["何が誤っていたか", "サーバの現在日時（タイムゾーン指定なし）から受注日を決めていた", "issue"],
 ["なぜ誤動作したか", "本番のコンテナはUTC。日本時間0:00〜8:59はUTCでは前日になる", "issue"],
 ["修正内容", "日本時間（Asia/Tokyo）を明示して受注日を決める", "tobe"]].forEach(([h, b, k], i) => {
  const y = 1.4 + i * 1.75;
  D.card(s, 8.2, y, 4.5, 1.55, k);
  D.text(s, h, 8.4, y + 0.12, 4.1, 0.35, { fontSize: 14, bold: true, color: k === "tobe" ? T.accent : T.issue });
  D.text(s, b, 8.4, y + 0.5, 4.1, 0.95, { fontSize: 13 });
});

// ROOT-1
D.part("真因");
s = D.content("真因：日時のルールが無く、境界を試験していなかった", { tag: "ROOT-1" });
const chain = (label, x, items, root) => {
  D.pill(s, label, x, 1.3, 2.4, "warn");
  items.forEach((t, i) => {
    const y = 1.85 + i * 1.05;
    D.card(s, x, y, 5.8, 0.8);
    D.text(s, `なぜ${i + 1}`, x + 0.15, y + 0.08, 0.9, 0.64, { fontSize: 12, bold: true, color: T.warn, valign: "middle" });
    D.text(s, t, x + 1.05, y + 0.08, 4.6, 0.64, { fontSize: 13, valign: "middle" });
    D.line(s, x + 2.9, y + 0.8, 0, 0.25, { arrow: false });
  });
  const y = 1.85 + items.length * 1.05;
  D.card(s, x, y, 5.8, 1.0, "warn");
  D.text(s, "真因  " + root, x + 0.15, y + 0.1, 5.5, 0.8, { fontSize: 14, bold: true, valign: "middle" });
};
chain("作り込み原因", 0.6, ["タイムゾーンを指定せずに現在日時を取得した", "開発端末（JST）では正しく動いて見えた", "日時の扱いを決めたルールが無かった"], "日時の扱い（保持・業務日付の決め方）が設計標準に無い");
chain("流出原因", 6.9, ["テストで前日扱いが発生しなかった", "テストデータが日中（9〜18時）だけ", "日付の境界がテスト観点に無かった"], "テスト観点に日付の境界が無く、試験環境のTZも本番と違う");

// HZ-1
D.part("横展開");
s = D.content("横展開観点：同じ書き方と、同じ穴を通った処理を調べる", { tag: "HZ-1" });
D.table(s, ["起点", "観点", "調べ方", "対象範囲"], [
  [{ t: "原因", k: "del" }, "タイムゾーン未指定で現在日時を取っている", "LocalDateTime.now() / LocalDate.now() / new Date() を検索", "バックエンド3・フロント1リポジトリ"],
  [{ t: "原因", k: "del" }, "タイムゾーンを持たない日時の列", "information_schema で timestamp without time zone を抽出", "DB 84テーブル"],
  [{ t: "真因", k: "chg" }, "日付で区切る処理（締め・集計・期限）", "バッチ・帳票一覧から日付条件を持つものを抽出", "バッチ12本・帳票20本"],
  [{ t: "真因", k: "chg" }, "本番と試験環境の設定差", "ECSタスク定義・RDSパラメータのTZを比較", "本番・検証・結合の3環境"],
], { x: 0.6, y: 1.4, w: 12.1, colW: [1.0, 3.6, 4.6, 2.9], rowH: 0.75 });

// HZ-2
s = D.content("横展開結果：3観点で要修正14件、要確認3件", { tag: "HZ-2", lead: "調査日：2026/11/20　対象コミット：main@a1b2c3d" });
[["現在日時の取得", ["検索ヒット", "41"], ["要修正", "7"], ["要確認", "3"], ["問題なし", "31"]],
 ["日時の列", ["対象列", "23"], ["要修正", "5"], ["要確認", "0"], ["問題なし", "18"]],
 ["日付で区切る処理", ["対象", "32"], ["要修正", "2"], ["要確認", "0"], ["問題なし", "30"]]].forEach(([name, ...cells], r) => {
  const y = 1.85 + r * 1.6;
  D.text(s, name, 0.6, y, 2.2, 1.2, { fontSize: 15, bold: true, valign: "middle" });
  cells.forEach(([lab, n], i) => {
    const x = 2.9 + i * 2.5, k = lab === "要修正" ? "issue" : lab === "要確認" ? "warn" : "grey";
    D.card(s, x, y, 2.1, 1.2, k);
    D.text(s, lab, x + 0.15, y + 0.1, 1.8, 0.3, { fontSize: 12, color: T.muted });
    D.text(s, n + " 件", x + 0.15, y + 0.4, 1.8, 0.7, { fontSize: 26, bold: true, color: k === "issue" ? T.issue : k === "warn" ? T.warn : T.dark, valign: "middle" });
    if (i === 0) D.arrow(s, x + 2.12, y + 0.42, 0.34, 0.36, "asis");
  });
});

// HZ-3
s = D.content("横展開結果：要修正・要確認の一覧（抜粋）", { tag: "HZ-3", lead: "全96件の判定は別紙 horizontal-check.csv" });
D.table(s, ["No", "観点", "箇所", "判定", "対応", "期限"], [
  ["1", "現在日時", "ShippingService.java:88", { t: "要修正", k: "del" }, "出荷日を日本時間で決める", "12/10"],
  ["2", "現在日時", "InvoiceBatch.java:142", { t: "要修正", k: "del" }, "締め日の判定を日本時間に", "12/10"],
  ["3", "現在日時", "DueDateUtil.ts:15", { t: "要修正", k: "del" }, "dayjs にタイムゾーン指定", "12/10"],
  ["4", "日時の列", "orders.order_date", { t: "要修正", k: "del" }, "date型に変更・データ移行", "12/24"],
  ["5", "現在日時", "AuditLogger.java:40", { t: "要確認", k: "chg" }, "監査要件をセキュリティ担当に確認", "12/3"],
], { x: 0.6, y: 1.7, w: 12.1, colW: [0.6, 1.6, 3.4, 1.2, 4.1, 1.2], rowH: 0.6 });

// PRV-1
D.part("再発防止");
s = D.content("再発防止：標準・ツール・テストの3方向で塞ぐ", { tag: "PRV-1" });
[["ルール・標準", "1", ["日時の扱いを設計標準に追記", "業務日付は Asia/Tokyo で決める"], "12/15", "レビューで標準の参照を確認"],
 ["ツール・自動化", "1", ["LocalDateTime.now() を静的解析で警告", "全環境のTZをIaCで統一"], "12/20", "CIで警告0件"],
 ["テスト観点", "2", ["日付の境界（0時前後）を観点に追加", "試験環境の設定を本番と同じに"], "12/15", "次回リリースの試験で実施"]].forEach(([h, n, items, due, chk], i) => {
  const x = 0.6 + i * 4.1;
  D.card(s, x, 1.4, 3.85, 4.1);
  D.pill(s, h, x + 0.2, 1.6, 2.2, "tobe"); D.marker(s, n, x + 3.3, 1.6, "warn");
  D.bullets(s, items, x + 0.2, 2.2, 3.45, 2.2, { fontSize: 14 });
  D.text(s, [{ text: "期限  ", options: { bold: true, color: T.muted } }, { text: due, options: { breakLine: true } }, { text: "効果の確認  ", options: { bold: true, color: T.muted } }, { text: chk }], x + 0.2, 4.15, 3.45, 1.2, { fontSize: 13 });
});
D.text(s, "番号は真因との対応（1：作り込み原因、2：流出原因）", 0.6, 5.7, 8, 0.3, { fontSize: 11, color: T.muted });

D.save("sample.pptx").then(f => console.log("saved", f));
