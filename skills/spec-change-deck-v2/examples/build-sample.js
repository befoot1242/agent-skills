// 見本: node examples/build-sample.js → sample.pptx
const fs = require("fs");
const { createDeck } = require("../scripts/deck-kit.js");
const D = createDeck(JSON.parse(fs.readFileSync(__dirname + "/theme.json", "utf8")));

D.part("表紙");
D.cover("受注一覧画面の仕様変更について", "検索条件・表示項目・表示件数の見直し", "2026年11月　開発チーム");

D.part("課題と対応案");
let s = D.content("受注一覧の検索・表示仕様を変更します", { tag: "UI-1", notes: "課題①〜③と変更①〜③が対応していることを説明する" });
D.pill(s, "現状の課題", 0.6, 1.3, 1.5, "issue"); D.pill(s, "対応案", 3.85, 1.3, 1.3, "navy");
[["顧客名で絞り込めず、全件を目で探している", "検索条件に顧客名・ステータスを追加"],
 ["進捗を見るのに詳細画面を1件ずつ開く", "一覧にステータス列を追加"],
 ["100件固定で、開くまでに時間がかかる", "表示件数を20／50／100から選択"]].forEach(([a, b], i) => {
  const y = 1.85 + i * 1.5;
  D.card(s, 0.6, y, 2.95, 1.3, "issue"); D.marker(s, i + 1, 0.72, y + 0.12);
  D.text(s, a, 1.15, y + 0.1, 2.3, 1.1, { fontSize: 13 }); D.arrow(s, 3.6, y + 0.45, 0.22, 0.4, "asis");
  D.card(s, 3.85, y, 2.95, 1.3); D.text(s, b, 4.0, y + 0.1, 2.7, 1.1, { fontSize: 13, bold: true });
});
D.pill(s, "AS-IS", 7.2, 1.3, 1.1, "asis"); D.image(s, null, 7.2, 1.8, 5.5, 2.3, "現行画面のキャプチャ");
D.pill(s, "TO-BE", 7.2, 4.3, 1.1, "tobe"); D.image(s, null, 7.2, 4.8, 5.5, 1.9, "変更後のイメージ");

D.part("AS-IS／TO-BE");
s = D.content("変更点一覧：受注一覧画面", { tag: "UI-3" });
D.table(s, ["No", "区分", "項目", { t: "AS-IS", k: "asis" }, { t: "TO-BE", k: "tobe" }, "影響範囲"], [
  ["1", { t: "追加", k: "add" }, "検索条件", "受注日のみ", { t: "顧客名・ステータスを追加", k: "new" }, "画面・検索API"],
  ["2", { t: "追加", k: "add" }, "一覧の列", "4列", { t: "ステータス列（色付き）", k: "new" }, "画面・一覧API"],
  ["3", { t: "変更", k: "chg" }, "表示件数", "100件固定", { t: "20/50/100選択（初期20）", k: "new" }, "画面・一覧API"],
], { x: 0.6, y: 1.4, w: 12.1, colW: [0.7, 1.0, 1.8, 2.6, 3.8, 2.2] });

s = D.content("改善結果：受注一覧 【記入】秒→【記入】秒", { tag: "PRF-3", lead: "計測条件：【記入】" });
s.addChart(D.pres.charts.BAR, [
  { name: "AS-IS", labels: ["受注一覧", "顧客検索"], values: [8.0, 4.5] },
  { name: "TO-BE", labels: ["受注一覧", "顧客検索"], values: [1.2, 0.9] },
], { x: 0.6, y: 1.8, w: 8, h: 4.6, barDir: "bar", chartColors: [D.T.asis, D.T.accent], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.0", catAxisOrientation: "maxMin",
     showLegend: true, legendPos: "b", catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
     valGridLine: { color: "E6E9ED", size: 0.5 }, catGridLine: { style: "none" } });
D.card(s, 9.0, 1.8, 3.7, 4.6, "grey"); D.text(s, "計測条件\n環境：【記入】\nデータ量：【記入】\n回数：【記入】", 9.2, 2.0, 3.3, 4.2, { fontSize: 13 });

D.save("sample.pptx").then(f => console.log("saved", f));
