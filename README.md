# だんどりナビ 買い物リスト

作る料理のレシピを登録してチェックすると、材料を料理をまたいで合算し、売り場ごとに並べます。

公開ページ: https://luckysharp5672.github.io/dandori-kaimono/

- レシピは、そのブラウザの中だけ（localStorage）に保存します
- 「家族と共有する」を使うと、買い物リスト（品名・量・料理名・担当の呼び名）を Firebase に置き、リンクを知っている人と一緒に使えます（ルール：`artifact/shopping.rules`）
- テスト: `npm test`
