/**
 * One Thing to Share — Drive bridge for the weekly WhatsApp import.
 *
 * Runs as you, so it can list, read and delete the exports in ONE folder of your Drive:
 * "uk-oburlar-exports". It refuses every request that doesn't carry the secret token, and it
 * never touches any other folder or file.
 *
 * Setup (once):
 *  1. script.google.com → New project → paste this file.
 *  2. Project Settings → Script properties → add BRIDGE_TOKEN = a long random string
 *     (the same value goes into the GitHub secret DRIVE_BRIDGE_TOKEN).
 *  3. Services (+) → add "Drive API" (advanced service) so deletes are permanent.
 *  4. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 *     Copy the web app URL into the GitHub secret DRIVE_BRIDGE_URL.
 */
var FOLDER_NAME = "uk-oburlar-exports";

function doPost(e) {
  var req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ error: "bad request" });
  }
  var token = PropertiesService.getScriptProperties().getProperty("BRIDGE_TOKEN");
  if (!token || req.token !== token) return reply({ error: "unauthorised" });

  var folder = findFolder();
  if (!folder) return reply({ files: [] });

  if (req.action === "list") {
    var files = [];
    var it = folder.getFiles();
    while (it.hasNext()) {
      var f = it.next();
      files.push({ id: f.getId(), name: f.getName(), created: f.getDateCreated().toISOString() });
    }
    return reply({ files: files });
  }

  var file = fileInFolder(folder, req.id);
  if (!file) return reply({ error: "not found" });

  if (req.action === "get") {
    return reply({ name: file.getName(), data: Utilities.base64Encode(file.getBlob().getBytes()) });
  }
  if (req.action === "delete") {
    try {
      Drive.Files.remove(file.getId()); // permanent
    } catch (err) {
      file.setTrashed(true); // without the Drive API service: to the bin (emptied after 30 days)
    }
    return reply({ ok: true });
  }
  return reply({ error: "unknown action" });
}

function findFolder() {
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : null;
}

/** Only files that sit directly in the exports folder. */
function fileInFolder(folder, id) {
  if (!id) return null;
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getId() === id) return f;
  }
  return null;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
