//настраивается сервер ASP.NET Core

//создаем builder: через него добавляются сервисы и читается конфигурация
var builder = WebApplication.CreateBuilder(args);

//собираем приложение с текущими настройками
var app = builder.Build();

//блок статических файлов: страница интерфейса и запросы работают на одном сервере


app.UseDefaultFiles();

//раздаем страницу, стили и скрипт из папки wwwroot
app.UseStaticFiles();

//запускаем сервер
app.Run();
