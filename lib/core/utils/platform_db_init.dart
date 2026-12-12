export 'platform_db_init_stub.dart'
    if (dart.library.io) 'platform_db_init_io.dart'
    if (dart.library.js_interop) 'platform_db_init_web.dart';
