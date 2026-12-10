import test from "node:test";
import assert from "node:assert/strict";
import {cityFriendWardrobe,defaultCityFriendLook} from "../src/city-friend-wardrobe.js";
import {cityCharacterCutout,hasCityCharacterCutout,isCityFriendLook} from "../src/city-character-cutouts.js";
import {getCityLocation} from "../src/city-navigation.js";

test("confirmed gym rooms and night venues choose a friend's matching outfit",()=>{
  for(const [id,wardrobe] of Object.entries(cityFriendWardrobe)){
    const [day,gym,evening]=Object.keys(wardrobe);
    for(const [room,expected] of [["cafe",day],["center",day],["gymweights",gym],["reception",gym],["restaurant",evening],["nightclub",evening],["stripclubvip",evening]]){
      const location=getCityLocation(room);
      assert.ok(location,room);
      assert.equal(defaultCityFriendLook(cityFriendWardrobe,id,location),expected);
    }
    assert.equal(defaultCityFriendLook(cityFriendWardrobe,id),day);
  }
  assert.equal(defaultCityFriendLook(cityFriendWardrobe,"sof",getCityLocation("gym")),null);
});

test("six transparent assets are distinct and character scoped",()=>{
  const seen=[];
  for(const [id,wardrobe] of Object.entries(cityFriendWardrobe)){
    assert.equal(hasCityCharacterCutout(id),true);
    for(const look of Object.keys(wardrobe)){
      assert.equal(isCityFriendLook(id,look),true);
      for(const other of Object.keys(cityFriendWardrobe).filter(key=>key!==id))assert.equal(isCityFriendLook(other,look),false);
      const asset=cityCharacterCutout(id,look);
      assert.equal(asset?.contentType,"image/webp");
      assert.ok(asset.bytes.length<512*1024);
      assert.ok(seen.every(bytes=>!bytes.equals(asset.bytes)));
      seen.push(asset.bytes);
    }
  }
});
