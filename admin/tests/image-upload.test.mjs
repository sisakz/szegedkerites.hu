import assert from "node:assert/strict";
import test from "node:test";
import {saveMedia} from "../worker/media.ts";
test("invalid images are rejected before storage", async ()=>{
  for(const bytes of [[],[1,2,3],new Uint8Array(1500001)]){
    await assert.rejects(saveMedia({},new File([new Uint8Array(bytes)],"bad.png"),"test"),/kép/);
  }
});
