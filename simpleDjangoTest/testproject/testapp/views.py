from django.shortcuts import render

# Create your views here.
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from .models import Data

@csrf_exempt
@require_POST
def put_data(request):
    print('handling put_data(request)')
    data = request.POST.get('data')
    if data is None:
        return JsonResponse({"error": "Missing form field 'data'"}, status=400)
    Data.objects.create(content=data)
    return JsonResponse({"status": "Data saved!"})

def get_data(request):
    print('handling get_data(request)')
    data_objects = Data.objects.all()
    data_list = [obj.content for obj in data_objects]
    return JsonResponse({"data": data_list})
