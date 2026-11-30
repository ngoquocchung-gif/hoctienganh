class QRCode:
    def __init__(self, *a, **k):
        self.data = []

    def add_data(self, data):
        self.data.append(data)

    def make(self, fit=True):
        pass

    def make_image(self, *a, **k):
        raise RuntimeError('qrcode is not installed in this test environment')


def make(data=None, **k):
    raise RuntimeError('qrcode is not installed in this test environment')
