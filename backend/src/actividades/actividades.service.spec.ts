import { Test, TestingModule } from '@nestjs/testing';
import { ActividadesService } from './actividades.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ActividadesService', () => {
  let service: ActividadesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActividadesService,
        {
          provide: PrismaService,
          useValue: {
            actividad: {
              findMany: jest.fn().mockResolvedValue([]),
              findUnique: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
              delete: jest.fn(),
            },
            requisitoEPP: {
              deleteMany: jest.fn(),
              createMany: jest.fn(),
            },
            puntoControl: {
              count: jest.fn().mockResolvedValue(0),
            },
          },
        },
      ],
    }).compile();

    service = module.get<ActividadesService>(ActividadesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
