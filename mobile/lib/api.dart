import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class Api {
  // Emulador Android: 10.0.2.2. Celular físico: IP de tu PC en la red.
  static const baseUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:3001',
  );

  static Future<String?> token() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString('token');
  }

  static Future<void> saveSession(String token, Map user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('token', token);
    await prefs.setString('email', user['email'] as String);
  }

  static Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('token');
    await prefs.remove('email');
  }

  static Future<dynamic> request(
    String path, {
    String method = 'GET',
    Map<String, dynamic>? body,
  }) async {
    final headers = <String, String>{'Content-Type': 'application/json'};
    final t = await token();
    if (t != null) headers['Authorization'] = 'Bearer $t';
    final uri = Uri.parse('$baseUrl$path');
    late http.Response res;
    if (method == 'POST') {
      res = await http.post(uri, headers: headers, body: jsonEncode(body ?? {}));
    } else if (method == 'DELETE') {
      res = await http.delete(uri, headers: headers);
    } else {
      res = await http.get(uri, headers: headers);
    }
    final data = jsonDecode(res.body.isEmpty ? '{}' : res.body);
    if (res.statusCode >= 400) {
      throw Exception(data['error'] ?? 'Error de red');
    }
    return data;
  }

  static Future<dynamic> uploadTicket(String filePath, {String? rfcId}) async {
    final t = await token();
    final req = http.MultipartRequest('POST', Uri.parse('$baseUrl/tickets'));
    if (t != null) req.headers['Authorization'] = 'Bearer $t';
    if (rfcId != null) req.fields['rfc_id'] = rfcId;
    req.files.add(await http.MultipartFile.fromPath('photo', filePath));
    final streamed = await req.send();
    final res = await http.Response.fromStream(streamed);
    final data = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      throw Exception(data['error'] ?? 'No se pudo subir el ticket');
    }
    return data;
  }
}
