// Sets the pivot of every sprite of the free set when Unity imports it.
// Written from the Unity 6 scripting reference. It has NOT been run in Unity.
//
// 1. python3 examples/unity/pivots.py path/to/free_set
// 2. Copy sprites/ and pivots.json to Assets/iso_set/ and this file to Assets/Editor/.
// 3. If the sprites were imported before, right-click the folder and choose Reimport.
// 4. To sort by pivot, also set Sprite Sort Point to Pivot on each Sprite Renderer:
//    that is a setting of the component, not of the image, so it is not set here.

// region: importer
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

public class IsoPivotImporter : AssetPostprocessor
{
    const string Folder = "Assets/iso_set/";

    [Serializable] class Entry { public string name; public float x; public float y; }
    [Serializable] class Table { public Entry[] sprites; }

    void OnPreprocessTexture()
    {
        if (!assetPath.StartsWith(Folder)) return;
        string json = File.ReadAllText(Folder + "pivots.json");
        var table = JsonUtility.FromJson<Table>(json);
        string file = Path.GetFileNameWithoutExtension(assetPath);
        Entry entry = table.sprites.FirstOrDefault(s => s.name == file);
        if (entry == null) return;

        var importer = (TextureImporter)assetImporter;
        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Single;
        importer.spritePixelsPerUnit = 80;    // one floor tile is one unit wide
        importer.filterMode = FilterMode.Point;
        importer.textureCompression = TextureImporterCompression.Uncompressed;

        var settings = new TextureImporterSettings();
        importer.ReadTextureSettings(settings);
        settings.spriteAlignment = (int)SpriteAlignment.Custom;
        settings.spritePivot = new Vector2(entry.x, entry.y);
        importer.SetTextureSettings(settings);
    }
}
// endregion
