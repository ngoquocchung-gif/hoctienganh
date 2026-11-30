from aiogram import Bot
from aiogram.types import FSInputFile, BufferedInputFile
async def send_image(bot:Bot,chat_id:int,image:bytes): return await bot.send_photo(chat_id,BufferedInputFile(image,filename='lesson.jpg'),caption=None)
async def send_audio(bot:Bot,chat_id:int,path:str,title:str): return await bot.send_audio(chat_id,FSInputFile(path,filename=title+'.mp3'),title=title,performer='English Coach AI')
