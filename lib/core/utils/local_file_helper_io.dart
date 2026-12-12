import 'dart:io';
import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

Widget? buildLocalFileImage(String? path, {double width = 44, double height = 44}) {
  if (path == null || path.isEmpty) return null;
  final f = File(path);
  if (!f.existsSync()) return null;
  return Image.file(f, width: width, height: height, fit: BoxFit.cover);
}

Future<String?> readLocalFileString(String path) async {
  final f = File(path);
  if (!await f.exists()) return null;
  return f.readAsString();
}

Future<String> saveLocalTextFile(String dirSubfolder, String fileName, String content) async {
  final dir = await getApplicationDocumentsDirectory();
  final targetDir = Directory(p.join(dir.path, dirSubfolder));
  if (!await targetDir.exists()) {
    await targetDir.create(recursive: true);
  }
  final file = File(p.join(targetDir.path, fileName));
  await file.writeAsString(content, flush: true);
  return file.path;
}
