use chrono::Local;

use num_format::SystemLocale;
use smartcalc::SmartCalc;

pub fn calculate(input: &str) -> String {
    let Ok(locale) = SystemLocale::default() else {
        return String::new();
    };
    // Abbreviations such as IST are ambiguous. Use the current offset, including DST.
    let timezone = Local::now().format("GMT%:z").to_string();

    let mut app = SmartCalc::default();

    app.set_decimal_seperator(locale.decimal().to_string());
    app.set_thousand_separator(locale.separator().to_string());
    // Resolve explicit IST independently of the machine's local offset.
    if app.set_timezone_alias("IST", 330).is_err() || app.set_timezone(timezone).is_err() {
        return String::new();
    }

    let language = "en".to_string();
    let results = app.execute(language, input);
    let mut rs = String::new();
    for result in results.lines.iter() {
        match result {
            Some(result) => match &result.result {
                Ok(output) => {
                    rs = output.output.to_string();
                }
                Err(error) => println!("Error : {}", error),
            },
            None => println!("No query"),
        }
    }
    return rs;
}

#[test]
fn smartcalc_understands_fractional_timezones() {
    let mut app = SmartCalc::default();
    for minutes in [330, 345, -210, 0] {
        let offset = chrono::FixedOffset::east_opt(minutes * 60).unwrap();
        let local = chrono::Utc::now().with_timezone(&offset);
        app.set_timezone(local.format("GMT%:z").to_string())
            .unwrap();
        assert_eq!(app.get_time_offset().offset, minutes);
    }
}

#[test]
fn explicit_indian_time_converts_to_utc() {
    assert_eq!(calculate("15:00 IST to UTC"), "09:30:00 UTC");
    assert_eq!(calculate("15:00 ist to UTC"), "09:30:00 UTC");
}
