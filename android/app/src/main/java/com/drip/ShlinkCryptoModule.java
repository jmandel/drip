package com.drip;

import android.util.Base64;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeMap;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.zip.Deflater;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

public class ShlinkCryptoModule extends ReactContextBaseJavaModule {
  private static final int KEY_BYTES = 32;
  private static final int IV_BYTES = 12;
  private static final int TAG_BYTES = 16;
  private static final int HMAC_SHA256_BYTES = 32;
  private static final byte[] KTC_AUTH_INFO = "ktc-shl/v1/auth".getBytes(StandardCharsets.UTF_8);
  private static final byte[] KTC_KEY_INFO = "ktc-shl/v1/key".getBytes(StandardCharsets.UTF_8);

  private final SecureRandom random = new SecureRandom();

  ShlinkCryptoModule(ReactApplicationContext context) {
    super(context);
  }

  @Override
  public String getName() {
    return "ShlinkCrypto";
  }

  @ReactMethod
  public void createCompactJwe(String plaintext, Promise promise) {
    try {
      byte[] key = new byte[KEY_BYTES];
      random.nextBytes(key);

      WritableMap result = new WritableNativeMap();
      result.putString("jwe", encryptCompactJwe(plaintext, key));
      result.putString("key", base64Url(key));
      promise.resolve(result);
    } catch (Exception e) {
      promise.reject("SHLINK_CRYPTO_FAILED", e);
    }
  }

  @ReactMethod
  public void createManagedCompactJwe(String plaintext, Promise promise) {
    try {
      byte[] masterSecret = new byte[KEY_BYTES];
      random.nextBytes(masterSecret);

      byte[] auth = hkdfSha256(masterSecret, KTC_AUTH_INFO, KEY_BYTES);
      byte[] key = hkdfSha256(masterSecret, KTC_KEY_INFO, KEY_BYTES);

      WritableMap result = new WritableNativeMap();
      result.putString("jwe", encryptCompactJwe(plaintext, key));
      result.putString("key", base64Url(key));
      result.putString("auth", base64Url(auth));
      promise.resolve(result);
    } catch (Exception e) {
      promise.reject("SHLINK_CRYPTO_FAILED", e);
    }
  }

  private String encryptCompactJwe(String plaintext, byte[] key) throws Exception {
    byte[] iv = new byte[IV_BYTES];
    random.nextBytes(iv);

    String protectedHeader = base64Url("{\"alg\":\"dir\",\"enc\":\"A256GCM\",\"zip\":\"DEF\",\"cty\":\"application/fhir+json\"}".getBytes(StandardCharsets.UTF_8));
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    GCMParameterSpec spec = new GCMParameterSpec(TAG_BYTES * 8, iv);
    cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), spec);
    cipher.updateAAD(protectedHeader.getBytes(StandardCharsets.US_ASCII));

    byte[] encrypted = cipher.doFinal(deflateRaw(plaintext.getBytes(StandardCharsets.UTF_8)));
    int cipherTextLength = encrypted.length - TAG_BYTES;
    byte[] cipherText = new byte[cipherTextLength];
    byte[] tag = new byte[TAG_BYTES];
    System.arraycopy(encrypted, 0, cipherText, 0, cipherTextLength);
    System.arraycopy(encrypted, cipherTextLength, tag, 0, TAG_BYTES);

    return protectedHeader
      + ".."
      + base64Url(iv)
      + "."
      + base64Url(cipherText)
      + "."
      + base64Url(tag);
  }

  private byte[] deflateRaw(byte[] input) {
    Deflater deflater = new Deflater(Deflater.DEFAULT_COMPRESSION, true);
    deflater.setInput(input);
    deflater.finish();

    ByteArrayOutputStream output = new ByteArrayOutputStream(input.length / 4);
    byte[] buffer = new byte[8192];

    while (!deflater.finished()) {
      int length = deflater.deflate(buffer);
      output.write(buffer, 0, length);
    }

    deflater.end();
    return output.toByteArray();
  }

  private byte[] hkdfSha256(byte[] inputKeyingMaterial, byte[] info, int length) throws Exception {
    byte[] salt = new byte[HMAC_SHA256_BYTES];
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(salt, "HmacSHA256"));
    byte[] pseudorandomKey = mac.doFinal(inputKeyingMaterial);

    byte[] output = new byte[length];
    byte[] previousBlock = new byte[0];
    int generated = 0;
    int counter = 1;

    while (generated < length) {
      mac.init(new SecretKeySpec(pseudorandomKey, "HmacSHA256"));
      mac.update(previousBlock);
      mac.update(info);
      mac.update((byte) counter);
      previousBlock = mac.doFinal();

      int bytesToCopy = Math.min(previousBlock.length, length - generated);
      System.arraycopy(previousBlock, 0, output, generated, bytesToCopy);
      generated += bytesToCopy;
      counter++;
    }

    return output;
  }

  private String base64Url(byte[] bytes) {
    return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
  }
}
