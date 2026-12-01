// v1.155.0：Dropbox のスクショの仕分け。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { okDropboxUrl, parseLook } from "../src/tools-shots.js";

test("Dropbox の 1 回きりの住所だけ受ける", () => {
  assert.equal(okDropboxUrl("https://uc9f.dl.dropboxusercontent.com/cd/0/get/abc/file"), true);
  assert.equal(okDropboxUrl("http://uc9f.dl.dropboxusercontent.com/x"), false);
  assert.equal(okDropboxUrl("https://evil.com/dl.dropboxusercontent.com"), false);
  assert.equal(okDropboxUrl("https://dl.dropboxusercontent.com.evil.com/x"), false);
});

test("AI の返事は決まった形に直す（分からなければ使わない）", () => {
  assert.deepEqual(parseLook('```json\n{"kind":"実績","title":"note 売上","why":"本人の売上通知","whose":"me","names":false}\n```'), { kind: "実績", title: "note 売上", why: "本人の売上通知", whose: "me", names: false });
  assert.equal(parseLook('{"kind":"なぞ","whose":"me"}').kind, "使わない");
  assert.equal(parseLook('{"kind":"お手本","whose":"me"}').whose, null);
  assert.throws(() => parseLook("だめ"), /読めません/);
});
