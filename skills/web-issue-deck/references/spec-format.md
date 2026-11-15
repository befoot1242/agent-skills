# spec.json の書式

`scripts/build_deck.js` が読む入力。**どの項目も省略可能**で、省略した文字は「【記入】」、省略した画像は空の画面枠になる。
画像パスは spec.json と同じフォルダからの相対パスでよい。

```jsonc
{
  "layout": "wide",            // wide | callout | zoom | all（--layout で上書き可）
  "output": "課題説明_No12.pptx",

  "meta": {
    "issueNo": "12", "system": "顧客管理システム",
    "title": "顧客検索画面で入力ミスによるエラーが多発している",   // 表紙タイトル（40字以内推奨）
    "subtitle": "課題の説明と対応方針のご提案",
    "date": "2026年11月10日", "team": "開発チーム", "author": "山田",
    "footer": "顧客管理システム 課題説明資料"
  },

  "premise": {
    "screen": "顧客検索画面（SCR-021）",
    "users": "窓口担当 約40名、1日約600回",
    "scene": "問い合わせ対応時に顧客を検索",
    "spec": "条件を入力し［検索］で一覧表示",
    "docs": "画面設計書 v1.4",
    "flow": ["ログイン", "メニュー", "顧客検索", "顧客詳細"],   // 最大5
    "flowTarget": 2,                                            // flow の中で強調する添字
    "screenImage": "asis.png"                                   // 省略時は issue.screenImage
  },

  "issue": {
    "screenImage": "asis.png",          // 現行画面（必須級）
    "problems": [                       // 1〜4件
      {
        "title": "必須項目がどれか分からない",       // 20字程度
        "desc": "必須表示がなく未入力エラーが月120件", // 40字程度
        "pos": [0.08, 0.30],            // マーカー位置（画像上の比率 x,y。左上=0,0）
        "crop": [0, 0.2, 0.55, 0.4],    // ズーム型の拡大範囲（x,y,幅,高さ の比率）
        "zoomImage": null,              // 拡大画像を別に持っている場合（cropより優先）
        // 課題の詳細の表／ズーム型の説明に使う
        "place": "検索条件エリア", "current": "必須/任意の見た目が同じ",
        "ideal": "必須項目が一目で分かる", "cause": "設計時の考慮漏れ",
        "level": "高",                  // 高 | 中 | 低
        "why": "未入力のまま検索→エラー→再入力",   // ズーム型「何が問題か」（省略時 desc）
        "impact": "月120件、1件2分の手戻り"
      }
    ],
    "facts": { "event": "…", "condition": "…", "impact": "…", "cause": "…（確定）" },
    "stats": [ { "value": "120件", "label": "月間エラー件数" } ]   // 最大4（コールアウト型は3）
  },

  "detail": { "repro": "①ログイン → ②… → ③…", "evidence": "問い合わせ管理表（10月分）" },

  "policy": {
    "asisImage": "asis.png",            // 省略時は issue.screenImage
    "tobeImage": "tobe.png",
    "changes": [                        // 1〜4件。通常は problems と同じ順番・同じ数
      {
        "title": "必須項目を明示する",
        "asis": "必須表示なし", "tobe": "ラベル横に「必須」バッジ",
        "target": "画面（Vue）", "effort": "1人日", "effect": "未入力エラー半減", "priority": "A",
        "asisPos": [0.08, 0.30], "tobePos": [0.12, 0.30],   // AS-IS / TO-BE 画像上のマーカー位置
        "asisCrop": [0, 0.2, 0.55, 0.4], "tobeCrop": [0, 0.2, 0.55, 0.4],  // ズーム型の切り出し
        "asisImage": null, "tobeImage": null               // 切り出し済み画像がある場合
      }
    ],
    "risk": "共通エラー部品を使う他画面の確認が必要",
    "schedule": [ { "label": "設計", "date": "11/17〜" }, { "label": "リリース", "date": "12/10" } ],  // 文字列でも可
    "decision": "②を本対応に含めるか"
  }
}
```

## 位置（pos / crop）の決め方

画像を Read で開いて、問題箇所の**中心**を目視で比率にする。例：幅1400pxの画像で x=120px なら 0.086。
- マーカーは指定位置を中心に置かれる。文字の真上にかぶるなら、要素の左端や右肩に少しずらす
- crop は問題箇所の周囲に少し余白を含めた範囲。AS-IS と TO-BE で同じ範囲を切ると比較しやすい
- 位置の目安が自信なければ、生成後のプレビューで確認してから微調整する

## 文字量の目安（はみ出し防止）

| 項目 | 目安 |
|---|---|
| meta.title | 40字以内 |
| problems[].title | 20字以内 |
| problems[].desc | 45字以内（ワイド型は問題点4件なら30字） |
| detail表のセル | 25字以内 |
| changes[].asis / tobe | 25字以内 |
| facts / risk / decision | 60字以内 |
