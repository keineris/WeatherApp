var builder = WebApplication.CreateBuilder(args);

//строка-секрет
var secretKey = builder.Configuration["SecretKey"];

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

app.Run();