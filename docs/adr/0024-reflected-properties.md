# ADR-0024 · 伪元素的反射属性表

- 状态：Accepted

## 背景

`PseudoElement` 让 `<script>` / `<link>` 在 shadow document 里"假装"成真正的标签：
每个属性（`async`、`charset`、`crossOrigin`、`defer`、`integrity`、`noModule`、
`referrerPolicy`、`type`，以及 link 那边的 `rel`、`as`、`media`、`disabled`）
都手写一遍 getter/setter，setter 里还要"纠正"一次——用同类型的辅助元素赋值，再把浏览器
归一化后的值和属性读回来。两半各写一遍，属性清单散落在代码里，漂移对编译器不可见；
`src/utils/PseudoElement.ts` 有 495 行，link 那半几乎没有被测过（76% 函数覆盖）。

## 决策

1. 反射属性收成两张表：`SCRIPT_REFLECTED_PROPERTIES` 与 `LINK_REFLECTED_PROPERTIES`
   （属性名 + 初始值）。
2. `reflectProperties()` 统一生成 getter/setter：setter 用辅助元素纠正值，并把对应的
   attribute 同步到元素上。
3. 三个不反射的属性仍各写各的：`src` / `href`（getter 返回绝对路径）、
   `event` / `htmlFor`（普通字符串）、`text`（写成一个文本节点）。
4. `createPretendingPrototype()` 负责两半共享的 `constructor` / `tagName` / `nodeName`。

## 后果

- `src/chrome/PseudoElement.ts` 495 → 248 行；"一个伪元素反射哪些属性"是一张表。
- link 那半的行为第一次有直接用例（30 条），反射逻辑的改动有安全网。
- 属性值仍由浏览器归一化（jsdom 与真实浏览器在 `as` / `disabled` 上并不一致，
  这被写进用例的注释里）。
