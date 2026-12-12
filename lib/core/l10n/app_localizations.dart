import 'package:flutter/material.dart';

class AppLocalizations {
  final Locale locale;
  AppLocalizations(this.locale);

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations) ??
        AppLocalizations(const Locale('en'));
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  bool get isMl => locale.languageCode == 'ml';

  String t(String key) {
    final map = isMl ? _ml : _en;
    return map[key] ?? _en[key] ?? key;
  }

  static const Map<String, String> _en = {
    'app_name': 'Nutrikapz',
    'app_subtitle': 'Business Manager',
    'nav_home': 'Home',
    'nav_sales': 'Sales',
    'nav_stock': 'Stock',
    'nav_customers': 'Customers',
    'nav_more': 'More',
    'business_overview': 'Business overview',
    'todays_income': "Today's income",
    'todays_sales': "Today's sales",
    'todays_expenses': "Today's expenses",
    'pending': 'Pending',
    'outstanding_payments': 'Outstanding payments',
    'available_stock': 'Available mushroom stock',
    'monthly_profit': 'Monthly profit',
    'quick_actions': 'Quick actions',
    'add_sale': 'Add Sale',
    'add_expense': 'Add Expense',
    'receive_payment': 'Receive Payment',
    'add_stock': 'Add Stock',
    'add_customer': 'Add Customer',
    'available_products': 'Available products',
    'recent_transactions': 'Recent transactions',
    'low_stock_alerts': 'Low-stock alerts',
    'expiry_alerts': 'Upcoming expiry alerts',
    'daily': 'Today',
    'weekly': 'Week',
    'monthly': 'Month',
    'custom': 'Custom',
    'products': 'Products',
    'inventory': 'Inventory',
    'movements': 'Movements',
    'batches': 'Batches',
    'expenses': 'Expenses',
    'production': 'Mushroom Production',
    'pickle_production': 'Pickle Production',
    'suppliers': 'Suppliers & Purchases',
    'reports': 'Reports & Analytics',
    'settings': 'Settings & Backup',
    'save': 'Save',
    'cancel': 'Cancel',
    'delete': 'Delete',
    'edit': 'Edit',
    'archive': 'Archive',
    'search': 'Search',
    'walk_in_customer': 'Walk-in Customer',
    'full_payment': 'Full Payment',
    'partial_payment': 'Partial Payment',
    'pay_later': 'Pay Later',
    'paid': 'Paid',
    'partial': 'Partial',
    'unpaid': 'Unpaid',
    'cancelled': 'Cancelled',
    'no_data': 'No records found',
    'unlock_app': 'Unlock Nutrikapz',
    'enter_pin': 'Enter your 4-digit PIN',
    'wrong_pin': 'Incorrect PIN. Please try again.',
    'language': 'Language',
    'theme': 'Theme',
    'english': 'English',
    'malayalam': 'മലയാളം (Malayalam)',
  };

  static const Map<String, String> _ml = {
    'app_name': 'ന്യൂട്രികാപ്സ്',
    'app_subtitle': 'ബിസിനസ് മാനേജർ',
    'nav_home': 'ഹോം',
    'nav_sales': 'വിൽപ്പന',
    'nav_stock': 'സ്റ്റോക്ക്',
    'nav_customers': 'ഉപഭോക്താക്കൾ',
    'nav_more': 'കൂടുതൽ',
    'business_overview': 'ബിസിനസ് സംഗ്രഹം',
    'todays_income': 'ഇന്നത്തെ വരുമാനം',
    'todays_sales': 'ഇന്നത്തെ വിൽപ്പന',
    'todays_expenses': 'ഇന്നത്തെ ചെലവുകൾ',
    'pending': 'ബാക്കി',
    'outstanding_payments': 'ലഭിക്കാനുള്ള തുക',
    'available_stock': 'ലഭ്യമായ കൂൺ സ്റ്റോക്ക്',
    'monthly_profit': 'മാസ ലാഭം',
    'quick_actions': 'വേഗത്തിലുള്ള പ്രവർത്തനങ്ങൾ',
    'add_sale': 'വിൽപ്പന ചേർക്കുക',
    'add_expense': 'ചെലവ് ചേർക്കുക',
    'receive_payment': 'പണം സ്വീകരിക്കുക',
    'add_stock': 'സ്റ്റോക്ക് ചേർക്കുക',
    'add_customer': 'ഉപഭോക്താവിനെ ചേർക്കുക',
    'available_products': 'ലഭ്യമായ ഉൽപ്പന്നങ്ങൾ',
    'recent_transactions': 'സമീപകാല ഇടപാടുകൾ',
    'low_stock_alerts': 'കുറഞ്ഞ സ്റ്റോക്ക് മുന്നറിയിപ്പ്',
    'expiry_alerts': 'കാലാവധി മുന്നറിയിപ്പ്',
    'daily': 'ഇന്ന്',
    'weekly': 'ആഴ്ച',
    'monthly': 'മാസം',
    'custom': 'കസ്റ്റം',
    'products': 'ഉൽപ്പന്നങ്ങൾ',
    'inventory': 'ഇൻവെന്ററി',
    'movements': 'നീക്കങ്ങൾ',
    'batches': 'ബാച്ചുകൾ',
    'expenses': 'ചെലവുകൾ',
    'production': 'കൂൺ കൃഷി',
    'pickle_production': 'അച്ചാർ നിർമ്മാണം',
    'suppliers': 'വിതരണക്കാർ & വാങ്ങലുകൾ',
    'reports': 'റിപ്പോർട്ടുകൾ',
    'settings': 'സെറ്റിംഗുകൾ & ബാക്കപ്പ്',
    'save': 'സേവ് ചെയ്യുക',
    'cancel': 'റദ്ദാക്കുക',
    'delete': 'നീക്കം ചെയ്യുക',
    'edit': 'തിരുത്തുക',
    'archive': 'ആർക്കൈവ്',
    'search': 'തിരയുക',
    'walk_in_customer': 'നേരിട്ടുള്ള ഉപഭോക്താവ്',
    'full_payment': 'മുഴുവൻ തുകയും',
    'partial_payment': 'ഭാഗിക പേയ്മെന്റ്',
    'pay_later': 'പിന്നീട് നൽകാം',
    'paid': 'അടച്ചു',
    'partial': 'ഭാഗികം',
    'unpaid': 'അടയ്ക്കാനുണ്ട്',
    'cancelled': 'റദ്ദാക്കി',
    'no_data': 'വിവരങ്ങൾ ലഭ്യമല്ല',
    'unlock_app': 'ന്യൂട്രികാപ്സ് തുറക്കുക',
    'enter_pin': '4-അക്ക പിൻ നൽകുക',
    'wrong_pin': 'പിൻ തെറ്റാണ്. വീണ്ടും ശ്രമിക്കുക.',
    'language': 'ഭാഷ',
    'theme': 'തീം',
    'english': 'English',
    'malayalam': 'മലയാളം',
  };
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) => ['en', 'ml'].contains(locale.languageCode);

  @override
  Future<AppLocalizations> load(Locale locale) async {
    return AppLocalizations(locale);
  }

  @override
  bool shouldReload(covariant LocalizationsDelegate<AppLocalizations> old) =>
      false;
}
