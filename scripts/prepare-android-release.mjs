import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const gradlePath = resolve("android/app/build.gradle");
let gradle = await readFile(gradlePath, "utf8");
const required = ["TITAN_ANDROID_KEYSTORE_PATH", "TITAN_ANDROID_KEY_ALIAS", "TITAN_ANDROID_KEY_PASSWORD", "TITAN_ANDROID_STORE_PASSWORD"];
for (const key of required) if (!process.env[key]) throw new Error("Missing signing environment variable: " + key);
if (!gradle.includes("android {")) throw new Error("Unexpected generated Gradle file; refusing to patch blindly.");
if (gradle.includes("signingConfigs.release")) throw new Error("Release signing config already exists; refusing duplicate patch.");

const signing = [
"    signingConfigs {",
"        release {",
"            storeFile file(System.getenv('TITAN_ANDROID_KEYSTORE_PATH'))",
"            storePassword System.getenv('TITAN_ANDROID_STORE_PASSWORD')",
"            keyAlias System.getenv('TITAN_ANDROID_KEY_ALIAS')",
"            keyPassword System.getenv('TITAN_ANDROID_KEY_PASSWORD')",
"        }",
"    }",
""
].join("\n");
gradle = gradle.replace("android {", "android {\n" + signing);

const releaseOpen = /(buildTypes\s*\{\s*release\s*\{)/;
if (!releaseOpen.test(gradle)) throw new Error("Generated Gradle file has no existing release build type; refusing duplicate block creation.");
gradle = gradle.replace(releaseOpen, "$1\n            signingConfig signingConfigs.release");
if (/minifyEnabled\s+false/.test(gradle)) gradle = gradle.replace(/minifyEnabled\s+false/, "minifyEnabled true");
else if (!/minifyEnabled\s+true/.test(gradle)) gradle = gradle.replace(releaseOpen, "$1\n            minifyEnabled true");
if (/shrinkResources\s+false/.test(gradle)) gradle = gradle.replace(/shrinkResources\s+false/, "shrinkResources true");
else if (!/shrinkResources\s+true/.test(gradle)) gradle = gradle.replace(releaseOpen, "$1\n            shrinkResources true");
gradle = gradle.replace(/proguardFiles\s+[^\\n]+/, "proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'");
if (!/proguardFiles\s+/.test(gradle)) gradle = gradle.replace(releaseOpen, "$1\n            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'");

await writeFile(gradlePath, gradle);
await writeFile(resolve("android/app/proguard-rules.pro"), [
"# Conservative Capacitor reflection/plugin safety rules. Review before publishing.",
"-keep class com.getcapacitor.** { *; }",
"-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }",
"-dontwarn com.getcapacitor.**",
""
].join("\n"));
process.stdout.write("Configured existing release build type for signed, minified AAB; signing material remains outside repository.\n");
